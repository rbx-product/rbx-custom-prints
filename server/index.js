import express from 'express'
import helmet from 'helmet'
import {rateLimit} from 'express-rate-limit'
import {createClient} from '@supabase/supabase-js'
import {z,ZodError} from 'zod'
import {randomBytes,randomUUID} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {defaultRules,quoteOrder,areas} from '../shared/pricing.js'
import {equalHex,hash,hmac,matchesCaptured,verifiesCheckout} from './payment.js'

const env=process.env
const sample=JSON.parse(readFileSync(new URL('../shared/catalogue.json',import.meta.url),'utf8'))
const db=env.SUPABASE_URL&&env.SUPABASE_SECRET_KEY?createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}}):null
const clientUrl=env.FRONTEND_ORIGIN
const site=env.PUBLIC_SITE_URL?.replace(/\/$/,'')
const razorMode=env.RAZORPAY_MODE==='live'?'live':'test'
const online=Boolean(db&&env.RAZORPAY_KEY_ID?.startsWith('rzp_'+razorMode+'_')&&env.RAZORPAY_KEY_SECRET&&env.RAZORPAY_WEBHOOK_SECRET)
const artwork=db?.storage.from('artwork')
const app=express()
const statuses=['Order placed','Payment confirmed','Design under review','Design approved','Printing in progress','Quality inspection','Packed','Shipped','Delivered','Order closed']
const contactSchema=z.object({
  name:z.string().trim().min(1).max(100),
  email:z.email().max(200),
  phone:z.string().regex(/^[6-9]\d{9}$/)
})
const deliverySchema=contactSchema.extend({
  address:z.string().trim().min(8).max(300),
  pincode:z.string().regex(/^[1-9]\d{5}$/),
  city:z.string().trim().min(1).max(80),
  state:z.string().trim().min(1).max(80)
})
const area=z.enum(['chest','a4','a3'])
const configuration=z.object({
  productId:z.string().regex(/^[a-z0-9-]{1,60}$/),colour:z.string().max(20),size:z.string().max(10),
  quantity:z.int().min(1).max(500),front:area.nullable(),back:area.nullable()
}).strict()
const bulkSchema=contactSchema.extend({
  productId:z.string().max(60),colour:z.string().max(20),
  placement:z.enum(['Front','Back','Front and back']),
  date:z.iso.date(),delivery:z.string().trim().min(1).max(180),notes:z.string().trim().max(2000),
  quantities:z.record(z.string().max(10),z.int().min(0).max(10000)),
  attachment:z.object({data:z.string().max(11200000),name:z.string().max(250)}).nullable()
})
const linesSchema=z.array(configuration).min(1).max(12)
const sendError=(status,message)=>Object.assign(new Error(message),{status})
const origin=(value)=>value?new URL(value).origin:null
const supabaseOrigin=origin(env.SUPABASE_URL)
app.disable('x-powered-by')
if(env.TRUST_PROXY_HOPS)app.set('trust proxy',Number(env.TRUST_PROXY_HOPS))
app.use(helmet({contentSecurityPolicy:{directives:{
  scriptSrc:["'self'",'https://checkout.razorpay.com'],
  imgSrc:["'self'",'data:',...(supabaseOrigin?[supabaseOrigin]:[])],
  frameSrc:['https://api.razorpay.com','https://checkout.razorpay.com'],
  connectSrc:["'self'",'https://api.razorpay.com','https://lumberjack.razorpay.com',...(supabaseOrigin?[supabaseOrigin]:[])],
  upgradeInsecureRequests:env.NODE_ENV==='production'?[]:null
}}}))
app.use('/api',(req,res,next)=>{
  res.set('Cache-Control','no-store')
  if(clientUrl && req.headers.origin===clientUrl){
    res.set('Access-Control-Allow-Origin',clientUrl)
    res.set('Access-Control-Allow-Methods','GET, POST, PUT, OPTIONS')
    res.set('Access-Control-Allow-Headers','Content-Type, Authorization, X-Order-Token')
    res.vary('Origin')
    if(req.method==='OPTIONS')return res.sendStatus(204)
  }
  next()
})
const limiter=(limit)=>rateLimit({windowMs:60000,limit,standardHeaders:'draft-8',legacyHeaders:false,
  handler:(_req,res)=>res.status(429).json({error:'Too many attempts. Try again in a minute.'})})
const checked=({data,error})=>{
  if(error){console.error('Store integration error',error.code??error.name,error.statusCode??'');throw sendError(502,'The store service could not complete this request.')}
  return data
}
function requireDb() {
  if(!db)throw sendError(503,'The store service is awaiting database setup.')
}
async function userFor(req) {
  const bearer=req.get('authorization')
  if(!bearer)return null
  requireDb()
  if(!bearer.startsWith('Bearer '))throw sendError(401,'Sign in again to continue.')
  const {data,error}=await db.auth.getUser(bearer.slice(7))
  if(error||!data.user)throw sendError(401,'Sign in again to continue.')
  return data.user
}
async function adminOnly(req,res,next) {
  const user=await userFor(req)
  if(!user)throw sendError(401,'Sign in as an administrator.')
  const role=checked(await db.from('user_roles').select('role').eq('user_id',user.id).eq('role','admin').maybeSingle())
  if(!role)throw sendError(403,'Administrator access is required.')
  req.admin=user.id
  next()
}
const audit=(actor,action,subject)=>db.from('audit_logs').insert({actor,action,subject}).then(checked)
async function catalogue() {
  if(!db)return {products:sample,rules:defaultRules}
  const [productRows,settings,printRows]=await Promise.all([
    db.from('products').select('data').eq('active',true).order('position').then(checked),
    db.from('pricing_rules').select('settings').eq('id',true).single().then(checked),
    db.from('print_areas').select('*').then(checked)
  ])
  const moneyRule=z.int().min(0).max(1000000)
  const safe=z.object({shipping:moneyRule.optional(),freeShipping:moneyRule.optional(),taxBps:z.int().min(0).max(10000).optional(),bulkAt:z.int().min(1).max(500).optional(),bulkBps:z.int().min(0).max(10000).optional()}).parse(settings.settings)
  const print={...areas}
  for(const item of printRows){
    if(!Object.hasOwn(areas,item.id))continue
    print[item.id]={...areas[item.id],price:item.price_paise/100,backPrice:item.back_price_paise/100}
  }
  return {products:productRows.map(row=>row.data),rules:{...defaultRules,...safe,print}}
}
async function finalQuote(items) {
  const catalogueData=await catalogue()
  const quantities=new Map()
  for(const item of items) {
    const quantity=(quantities.get(item.productId)??0)+item.quantity
    quantities.set(item.productId,quantity)
    if(quantity>(catalogueData.products.find(product=>product.id===item.productId)?.stock??0))throw sendError(409,'Requested quantity exceeds current garment stock.')
  }
  try {return quoteOrder(catalogueData.products,items,catalogueData.rules)}
  catch(error){throw sendError(400,error.message)}
}
const orderFields='id, status, paid, total, created_at, shipment, history'
async function findOrder(req) {
  requireDb()
  const id=z.uuid().parse(req.params.id)
  const row=checked(await db.from('orders').select(orderFields+', token_hash,user_id,provider_order,customer,items,quote').eq('id',id).maybeSingle())
  const token=req.get('x-order-token')
  if(row && token && token.length<=100 && equalHex(row.token_hash,hash(token)))return row
  const identity=await userFor(req)
  if(row && identity && row.user_id===identity.id)return row
  throw sendError(404,'Order unavailable. Check your order ID and private tracking code.')
}
async function razor(path,body) {
  if(!online)throw sendError(503,'Razorpay checkout is awaiting store setup.')
  const response=await fetch('https://api.razorpay.com/v1'+path,{
    method:body?'POST':'GET',
    headers:{Authorization:'Basic '+Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64'),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw sendError(502,'Razorpay is temporarily unavailable.')
  return response.json()
}
async function recordCapture(orderId,paymentId,amount) {
  return checked(await db.rpc('record_rbx_capture',{gateway_order:orderId,gateway_payment:paymentId,amount_paise:amount}))
}
function assetMime(bytes) {
  if(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return 'image/png'
  if(bytes.subarray(0,3).equals(Buffer.from('ffd8ff','hex')))return 'image/jpeg'
  if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp'
  if(/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(bytes.toString('utf8',0,1024)))return 'image/svg+xml'
  return null
}
function checkOriginal(bytes) {
  if(bytes.length===0 || bytes.length>8388608 || !assetMime(bytes))throw sendError(400,'Choose a supported artwork file below 8 MB.')
}
app.post('/api/webhooks/razorpay',limiter(300),express.raw({type:'application/json',limit:'180kb'}),async(req,res)=>{
  requireDb()
  if(!env.RAZORPAY_WEBHOOK_SECRET)throw sendError(503,'Webhook configuration is required.')
  if(!Buffer.isBuffer(req.body)||!equalHex(hmac(req.body,env.RAZORPAY_WEBHOOK_SECRET),req.get('x-razorpay-signature')))throw sendError(401,'Invalid webhook signature.')
  let body
  try{body=JSON.parse(req.body.toString('utf8'))}catch{throw sendError(400,'Invalid webhook body.')}
  const payment=body.payload?.payment?.entity
  if(body.event==='payment.captured'&&payment?.status==='captured'&&payment.currency==='INR'&&Number.isSafeInteger(payment.amount)){
    await recordCapture(payment.order_id,payment.id,payment.amount)
  }
  res.sendStatus(204)
})
app.use('/api',limiter(180), (req,res,next) => express.json({limit:req.path==='/bulk'?'12mb':'96kb'})(req,res,next))
app.get('/api/health',(_req,res)=>res.json({ok:true}))
app.get('/api/config',(_req,res)=>res.json({online,catalogue:db?'database':'sample'}))
app.get('/api/catalogue',async(_req,res)=>res.json({...await catalogue(),whatsapp:env.WHATSAPP_NUMBER?.replace(/\D/g,'')}))
app.post('/api/quote',async(req,res)=>res.json(await finalQuote(linesSchema.parse(req.body?.items))))
app.post('/api/orders',limiter(20),async(req,res)=>{
  if(!online)throw sendError(503,'Razorpay checkout is awaiting store setup.')
  const {customer,items}=z.object({customer:deliverySchema,items:linesSchema}).parse(req.body)
  const user=await userFor(req)
  const quote=await finalQuote(items)
  if(quote.total<=0)throw sendError(400,'Order total must be greater than zero.')
  const token=randomBytes(24).toString('hex')
  const id=checked(await db.rpc('create_rbx_order',{owner_id:user?.id??null,tracking_hash:hash(token),amount:quote.total,details:customer,configurations:items,totals:quote}))
  res.status(201).json({id,token})
})
app.get('/api/orders',async(req,res)=>{
  const user=await userFor(req)
  if(!user)throw sendError(401,'Sign in to view your orders.')
  res.json(checked(await db.from('orders').select(orderFields).eq('user_id',user.id).order('created_at',{ascending:false}).limit(100)))
})
app.get('/api/orders/:id',limiter(30),async(req,res)=>{
  const {id,status,paid,total,created_at,shipment,history}=await findOrder(req)
  res.json({id,status,paid,total,created_at,shipment,history})
})
app.put('/api/orders/:id/assets/:line/:file',express.raw({type:'application/octet-stream',limit:'12mb'}),async(req,res)=>{
  const order=await findOrder(req)
  const line=z.coerce.number().int().min(0).max(order.items.length-1).parse(req.params.line)
  const file=z.string().regex(/^(design\.json|(?:front|back)-(?:preview\.png|print\.png|original-\d{1,2}))$/).parse(req.params.file)
  const key='orders/'+order.id+'/'+line+'/'+file
  if(order.provider_order||order.paid) {
    const existing=checked(await db.from('design_assets').select('id').eq('object_path',key).maybeSingle())
    if(!existing)throw sendError(409,'Artwork is fixed after checkout opens.')
    return res.json({uploaded:true})
  }
  if(!Buffer.isBuffer(req.body)||!req.body.length)throw sendError(400,'Artwork is missing.')
  const asset=req.body
  if(file.endsWith('.png')&&assetMime(asset)!=='image/png')throw sendError(400,'Print and preview assets must be PNG files.')
  if(file.includes('original'))checkOriginal(asset)
  if(file.endsWith('.json')){
    if(asset.length>100000)throw sendError(413,'The editable design is too large.')
    try{const design=JSON.parse(asset);if(!design || typeof design.layers!=='object')throw new Error()}catch{throw sendError(400,'Invalid design document.')}
  }
  checked(await artwork.upload(key,asset,{contentType:'application/octet-stream',upsert:true}))
  checked(await db.from('design_assets').upsert({order_id:order.id,object_path:key,kind:file},{onConflict:'object_path'}))
  res.json({uploaded:true})
})
app.post('/api/orders/:id/payment',limiter(25),async(req,res)=>{
  const order=await findOrder(req)
  if(order.paid||order.status!==0)throw sendError(409,'This order is no longer payable.')
  let gateway=order.provider_order
  if(!gateway){
    const files=checked(await db.from('design_assets').select('object_path').eq('order_id',order.id))
    const names=new Set(files.map(file=>file.object_path))
    for(const [i,line] of order.items.entries()){
      if(!line.front&&!line.back)continue
      const prefix='orders/'+order.id+'/'+i+'/'
      const required=['design.json','front-preview.png','back-preview.png']
      if(line.front)required.push('front-print.png')
      if(line.back)required.push('back-print.png')
      if(required.some(name=>!names.has(prefix+name)))throw sendError(400,'Upload your complete artwork before paying.')
    }
    const created=await razor('/orders',{amount:order.total,currency:'INR',receipt:order.id})
    const updated=checked(await db.from('orders').update({provider_order:created.id}).eq('id',order.id).is('provider_order',null).eq('status',0).select('provider_order').maybeSingle())
    gateway=updated?.provider_order??checked(await db.from('orders').select('provider_order').eq('id',order.id).eq('status',0).single()).provider_order
  }
  if(!online)throw sendError(503,'Razorpay checkout is awaiting store setup.')
  res.json({key:env.RAZORPAY_KEY_ID,order_id:gateway,amount:order.total})
})
app.post('/api/orders/:id/verify',limiter(25),async(req,res)=>{
  const order=await findOrder(req)
  const payload=z.object({razorpay_order_id:z.string().regex(/^order_[\w]+$/),razorpay_payment_id:z.string().regex(/^pay_[\w]+$/),razorpay_signature:z.string().length(64)}).parse(req.body)
  if(!online || !order.provider_order || payload.razorpay_order_id!==order.provider_order ||
    !verifiesCheckout(order.provider_order,payload.razorpay_payment_id,payload.razorpay_signature,env.RAZORPAY_KEY_SECRET))throw sendError(400,'Payment verification failed.')
  const payment=await razor('/payments/'+payload.razorpay_payment_id)
  const paid=matchesCaptured(payment,order)&&await recordCapture(order.provider_order,payment.id,payment.amount)
  res.json({paid})
})
app.post('/api/bulk',limiter(8),async(req,res)=>{
  requireDb()
  const {attachment,...details}=bulkSchema.parse(req.body)
  const {products}=await catalogue()
  const product=products.find(product=>product.id===details.productId)
  if(!product || !product.colours.includes(details.colour) || Object.keys(details.quantities).some(size=>!product.sizes.includes(size)))throw sendError(400,'Choose an available garment and size.')
  if(!Object.values(details.quantities).some(quantity=>quantity>0))throw sendError(400,'Enter a size breakdown.')
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',dateStyle:'short'}).format(new Date())
  if(details.date<today)throw sendError(400,'Choose a delivery date in the future.')
  const id=randomUUID()
  const key=attachment?'bulk/'+id+'/original':null
  if(attachment){
    const match=attachment.data.match(/^data:[^,]*;base64,([A-Za-z0-9+/=]+)$/)
    if(!match)throw sendError(400,'Artwork could not be read.')
    const bytes=Buffer.from(match[1],'base64')
    checkOriginal(bytes)
    details.artwork_name=attachment.name
    checked(await artwork.upload(key,bytes,{contentType:'application/octet-stream'}))
  }
  try {checked(await db.from('bulk_enquiries').insert({id,details,attachment:key}))}
  catch(error){if(key) await artwork.remove([key]);throw error}
  res.status(201).json({id})
})
app.use('/api/admin',adminOnly)
app.get('/api/admin',async(_req,res)=>{
  const [orders,bulk,products,expenses]=await Promise.all([
    db.from('orders').select(orderFields+',customer,items').order('created_at',{ascending:false}).limit(100).then(checked),
    db.from('bulk_enquiries').select('id,details,attachment,status,quote').order('created_at',{ascending:false}).limit(100).then(checked),
    db.from('products').select('id,data,active').order('position').then(checked),
    db.from('expenses').select('id,category,amount,notes').order('created_at',{ascending:false}).limit(100).then(checked)
  ])
  res.json({orders,bulk,products,expenses})
})
app.post('/api/admin/orders/:id',async(req,res)=>{
  const target_id=z.uuid().parse(req.params.id)
  const update=z.object({status:z.coerce.number().int().min(0).max(9),courier:z.string().trim().max(80),tracking:z.string().trim().max(100),note:z.string().trim().max(400)}).parse(req.body)
  const ok=checked(await db.rpc('update_rbx_status',{target_id,new_status:update.status,new_courier:update.courier,new_tracking:update.tracking,production_note:update.note,admin_id:req.admin}))
  if(!ok)throw sendError(409,'This status transition is unavailable. Shipped orders require courier details.')
  res.json({ok})
})
async function signedDownload(path,name) {
  return checked(await artwork.createSignedUrl(path,120,{download:name})).signedUrl
}
app.get('/api/admin/orders/:id/assets',async(req,res)=>{
  const id=z.uuid().parse(req.params.id)
  const rows=checked(await db.from('design_assets').select('object_path,kind').eq('order_id',id))
  await audit(req.admin,'artwork.sign',id)
  res.json(await Promise.all(rows.map(async row=>{
    const [, , line, file]=row.object_path.split('/')
    const name='garment-'+(Number(line)+1)+'-'+file
    return {name,url:await signedDownload(row.object_path,name)}
  })))
})
app.get('/api/admin/bulk/:id/asset',async(req,res)=>{
  const id=z.uuid().parse(req.params.id)
  const row=checked(await db.from('bulk_enquiries').select('attachment,details').eq('id',id).maybeSingle())
  if(!row?.attachment)throw sendError(404,'Artwork unavailable.')
  const name=(row.details.artwork_name??'enquiry-artwork').replace(/[^a-z0-9._-]/gi,'_')
  await audit(req.admin,'bulk.artwork.sign',id)
  res.json({url:await signedDownload(row.attachment,name)})
})
const rupees=z.coerce.number().min(0).max(10000000).transform(value=>Math.round(value*100))
app.post('/api/admin/bulk/:id',async(req,res)=>{
  const id=z.uuid().parse(req.params.id)
  const {status,...quote}=z.object({status:z.enum(['new','quoted','approved','declined']),amount:rupees,advance:rupees,notes:z.string().max(500)}).parse(req.body)
  if(quote.advance>quote.amount)throw sendError(400,'Advance cannot exceed the total quote.')
  checked(await db.from('bulk_enquiries').update({status,quote}).eq('id',id).select('id').single())
  await audit(req.admin,'quotation.update',id)
  res.json({ok:true})
})
app.post('/api/admin/products/:id',async(req,res)=>{
  const {id}=req.params
  const changes=z.object({price:rupees,stock:z.coerce.number().int().min(0).max(100000),active:z.enum(['true','false'])}).parse(req.body)
  const row=checked(await db.from('products').select('data').eq('id',id).maybeSingle())
  if(!row)throw sendError(404,'Garment unavailable.')
  checked(await db.from('products').update({active:changes.active==='true',data:{...row.data,price:changes.price/100,stock:changes.stock}}).eq('id',id))
  await audit(req.admin,'product.update',id)
  res.json({ok:true})
})
app.post('/api/admin/expenses',async(req,res)=>{
  const expense=z.object({category:z.enum(['Garments','DTF transfers','Packaging','Electricity','Shipping','Marketing','Machinery','Gateway fees','Other']),amount:rupees.refine(value=>value>0),notes:z.string().max(300)}).parse(req.body)
  const row=checked(await db.from('expenses').insert(expense).select('id').single())
  await audit(req.admin,'expense.add',row.id)
  res.json({id:row.id})
})
app.get('/api/admin/report',async(req,res)=>{
  const month=z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/).parse(req.query.month)
  const start=new Date(month+'-01T00:00:00+05:30')
  const [year,index]=month.split('-').map(Number)
  const end=new Date(Date.UTC(year,index,1)-19800000)
  const [orders,expenses]=await Promise.all([
    db.from('orders').select('id,total,paid_at').gte('paid_at',start.toISOString()).lt('paid_at',end.toISOString()).eq('paid',true).then(checked),
    db.from('expenses').select('created_at,category,amount,id').gte('created_at',start.toISOString()).lt('created_at',end.toISOString()).then(checked)
  ])
  await audit(req.admin,'report.export',month)
  res.json({csv:['Type,Reference,Category,Date,Amount INR',...orders.map(row=>['Sale',row.id,'Order',row.paid_at,(row.total/100).toFixed(2)].join(',')),...expenses.map(row=>['Expense',row.id,row.category,row.created_at,(row.amount/100).toFixed(2)].join(','))].join('\r\n')})
})
app.use('/api',(_req,res)=>res.status(404).json({error:'API route unavailable.'}))
if(site)app.get('/sitemap.xml',async(_req,res)=>{
  const {products}=await catalogue()
  const pages=['/','/shop','/studio','/bulk','/about','/contact','/faq','/size-guide',...products.map(product=>'/products/'+product.id)]
  res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+pages.map(path=>'<url><loc>'+site+path+'</loc></url>').join('')+'</urlset>')
})
const dist=fileURLToPath(new URL('../dist/',import.meta.url))
if(existsSync(dist)){
  app.use(express.static(dist,{index:false,setHeaders:(res,path)=>{if(path.endsWith('sw.js'))res.setHeader('Cache-Control','no-cache')}}))
  app.get('/{*path}',(_req,res)=>res.sendFile('index.html',{root:dist}))
}
app.use((error,_req,res,_next)=>{
  if(error instanceof ZodError)return res.status(400).json({error:'Check the submitted fields and try again.'})
  const status=error.status??500
  if(status>=500&&!error.status)console.error(error)
  res.status(status).json({error:status===413?'The uploaded file exceeds the size limit.':status===500?'Unexpected store error.':error.message})
})
if(process.env.NODE_ENV!=='test')app.listen(Number(env.PORT??8787),'0.0.0.0',()=>console.log('RBX API listening on port '+(env.PORT??8787)))
export {app}
