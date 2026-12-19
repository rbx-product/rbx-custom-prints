import {useEffect,useState,type FormEvent} from 'react'
import {Link,useLocation,useNavigate,useSearchParams} from 'react-router-dom'
import {ArrowRight,MessageCircle,Package,Trash2} from 'lucide-react'
import {money,quoteOrder,colours,areas} from '../shared/pricing.js'
import {download,hasPrint,lineFor,pagesPreview,productFor,products,siteAsset,statuses,whatsAppUrl,type Design,type Side} from './data'
import {Button} from './button'
import {PageTitle} from './storefront'
import {useShop} from './store'
import {api,dateLabel,post,type StoreOrder} from './api'

function Preview({design}:{design:Design}) {
  const [src,setSrc]=useState(siteAsset('images/'+productFor(design.productId).image+'.webp'))
  useEffect(()=>{
    let active=true
    import('./artwork').then(({renderArtwork})=>renderArtwork(design,hasPrint(design,'front')?'front':'back',true)).then(value=>{if(active)setSrc(value)}).catch(()=>{})
    return ()=>{active=false}
  },[design])
  return <img className="bag-preview" src={src} alt="Garment design preview"/>
}
const empty=<div className="empty"><p>Your bag is empty.</p><Button asChild><Link to="/studio">Create a design <ArrowRight size={16}/></Link></Button></div>
function priceFor(cart:Design[]) {
  return quoteOrder(products,cart.map(lineFor))
}
function PriceBlock({cart}:{cart:Design[]}) {
  try {
    const quote=priceFor(cart)
    return <dl className="checkout-prices"><dt>Garments and printing</dt><dd>{money(quote.subtotal/100)}</dd><dt>Estimated shipping</dt><dd>{money(quote.shipping/100)}</dd>{quote.tax>0&&<><dt>Estimated tax</dt><dd>{money(quote.tax/100)}</dd></>}<dt>Total estimate</dt><dd>{money(quote.total/100)}</dd></dl>
  } catch(error) {return <p className="error">{(error as Error).message}</p>}
}
function Bag() {
  const shop=useShop()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const request=shop.cart.map(item=>productFor(item.productId).name+' · '+colours[item.colour].name+' · '+item.size+' × '+item.quantity+
    ' · '+(['front','back'] as const).filter(side=>hasPrint(item,side)).map(side=>side+' '+areas[item.areas[side]].name).join(', ')+(item.notes?' · '+item.notes:''))
  const message=whatsAppUrl('Hi RBX, I would like to order these garments. I can attach the design package.\n\n'+request.join('\n'))
  async function exportBag() {
    setBusy(true);setError('')
    try {
      const {renderArtwork}=await import('./artwork')
      const packageData=await Promise.all(shop.cart.map(async design=>{
        const sides=await Promise.all((['front','back'] as const).map(async side=>({
          side, preview:await renderArtwork(design,side,true),
          print:hasPrint(design,side)?await renderArtwork(design,side):null,
          widthCm:areas[design.areas[side]].width,heightCm:areas[design.areas[side]].height
        })))
        return {design,sides}
      }))
      download(new Blob([JSON.stringify(packageData,null,2)],{type:'application/json'}),'rbx-order-designs.json')
      shop.notify('Design package ready to attach to your message.')
    }catch(error){setError((error as Error).message)}finally{setBusy(false)}
  }
  return <section className="shell section"><PageTitle label="YOUR ORDER" title="Shopping bag"/>
    {!shop.ready?<p>Loading your bag…</p>:!shop.cart.length?empty:<div className="purchase-grid"><div className="stack">
      {shop.cart.map(item=><article className="panel bag-item" key={item.id}><Preview design={item}/><div><h2>{productFor(item.productId).name}</h2><p>{colours[item.colour].name} · {item.size}</p><Link className="accent small" to={'/studio?item='+item.id}>Edit design</Link></div>
        <label className="field bag-quantity">Qty<input type="number" min={1} max={productFor(item.productId).stock} value={item.quantity} onChange={e=>{const quantity=Math.max(1,Math.min(productFor(item.productId).stock,Math.floor(e.target.valueAsNumber||1)));void shop.changeCart(items=>items.map(i=>i.id===item.id?{...i,quantity}:i)).catch(err=>setError(err.message))}}/></label>
        <button className="icon-button" aria-label="Remove item" onClick={()=>shop.changeCart(items=>items.filter(i=>i.id!==item.id)).catch(err=>setError(err.message))}><Trash2 size={17}/></button>
      </article>)}
    </div><aside className="panel stack"><h2>Order summary</h2><PriceBlock cart={shop.cart}/>{pagesPreview?<p>Preview only. Your bag is saved on this device.</p>:<Button asChild><Link to="/checkout">Continue to checkout <ArrowRight size={17}/></Link></Button>}<Button variant="outline" disabled={busy} onClick={exportBag}>Download design package</Button>
      {message&&<Button variant="outline" asChild><a href={message} target="_blank" rel="noreferrer"><MessageCircle size={16}/> Order on WhatsApp</a></Button>}{message&&<p>Attach the downloaded package when you message RBX.</p>}{error&&<p className="error" role="alert">{error}</p>}</aside></div>}
  </section>
}
function Saved() {
  const shop=useShop()
  return <section className="shell section"><PageTitle label="DESIGN STUDIO" title="Saved designs">These drafts are stored on this device.</PageTitle>
    {!shop.ready?<p>Loading saved designs…</p>:shop.drafts.length?<div className="product-grid">{shop.drafts.map(design=><article className="panel stack" key={design.id}><Preview design={design}/><h2>{productFor(design.productId).name}</h2><Button asChild><Link to={'/studio?draft='+design.id}>Resume design</Link></Button><Button variant="ghost" onClick={()=>{if(window.confirm('Delete this saved design?'))void shop.removeDraft(design.id).catch(error=>shop.notify(error.message))}}>Delete draft</Button></article>)}</div>:<div className="empty"><p>No saved designs yet.</p><Button asChild><Link to="/studio">Open design studio</Link></Button></div>}
  </section>
}
type PaymentResult={razorpay_payment_id:string,razorpay_order_id:string,razorpay_signature:string}
type PaymentOptions={key:string,order_id:string,amount:number,currency:string,name:string,prefill:{name:string,email:string,contact:string},handler:(result:PaymentResult)=>void,modal:{ondismiss:()=>void}}
type RazorpayConstructor=new (options:PaymentOptions)=>{open:()=>void}
async function loadRazorpay() {
  const current=()=> (window as Window&{Razorpay?:RazorpayConstructor}).Razorpay
  if(!current()) await new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://checkout.razorpay.com/v1/checkout.js'
    script.onload=()=>resolve()
    script.onerror=()=>reject(new Error('Could not load Razorpay. Please try again.'))
    document.head.append(script)
  })
  const Razorpay=current()
  if(!Razorpay)throw new Error('Razorpay could not be opened.')
  return Razorpay
}
const phonePattern='[6-9][0-9]{9}'
const pincodePattern='[1-9][0-9]{5}'
const customerFields=<><label>Name<input name="name" required maxLength={100} autoComplete="name"/></label><label>Email<input name="email" type="email" required maxLength={200} autoComplete="email"/></label><label>Mobile number<input name="phone" type="tel" required maxLength={10} pattern={phonePattern} autoComplete="tel-national" title="10-digit Indian mobile number"/></label></>
type Access={id:string,token:string}
type PendingOrder=Access&{customer:Record<string,string>,assetsReady:boolean}
async function uploadDesign(order:Access,design:Design,index:number) {
  const {artworkBlob,renderArtwork}=await import('./artwork')
  const path='/orders/'+order.id+'/assets/'
  async function upload(name:string,blob:Blob) {
    return api(path+index+'/'+name,{method:'PUT',body:blob,headers:{'x-order-token':order.token,'content-type':'application/octet-stream'}})
  }
  const stripped={...design,layers:{front:design.layers.front.map(({src,original,...item})=>item),back:design.layers.back.map(({src,original,...item})=>item)}}
  await upload('design.json',new Blob([JSON.stringify(stripped)]))
  const sides:Side[]=['front','back']
  for(const side of sides){
    await upload(side+'-preview.png',artworkBlob(await renderArtwork(design,side,true)))
    if(hasPrint(design,side))await upload(side+'-print.png',artworkBlob(await renderArtwork(design,side)))
    for(const [i,layer] of design.layers[side].entries()){
      if(layer.original)await upload(side+'-original-'+i,artworkBlob(layer.original))
    }
  }
}
function Checkout() {
  const shop=useShop()
  const [config,setConfig]=useState<{online:boolean,reason?:string}>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [pending,setPending]=useState<PendingOrder>()
  const navigate=useNavigate()
  useEffect(()=>{api<{online:boolean;reason?:string}>('/config').then(setConfig).catch(()=>setConfig({online:false}))},[])
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    setBusy(true)
    setError('')
    const customer=pending?.customer ?? Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
    try {
      const Razorpay=await loadRazorpay()
      const order=pending ?? {...await post<Access>('/orders',{customer,items:shop.cart.map(lineFor)}),customer,assetsReady:false}
      if(!pending)setPending(order)
      if(!order.assetsReady) {
        for(const [index,design] of shop.cart.entries()){
          if(hasPrint(design,'front')||hasPrint(design,'back'))await uploadDesign(order,design,index)
        }
        setPending({...order,assetsReady:true})
      }
      const gateway=await api<{key:string,order_id:string,amount:number}>('/orders/'+order.id+'/payment',{method:'POST',headers:{'x-order-token':order.token}})
      new Razorpay({...gateway,currency:'INR',name:'RBX Custom Prints',prefill:{name:customer.name,email:customer.email,contact:customer.phone},
        handler:async result=>{
          try {
            const verified=await api<{paid:boolean}>('/orders/'+order.id+'/verify',{method:'POST',headers:{'x-order-token':order.token},body:JSON.stringify(result)})
            if(verified.paid)await shop.changeCart(()=>[]).catch(()=>shop.notify('Payment confirmed. The updated bag could not be stored on this device.'))
            navigate('/track',{state:{id:order.id,token:order.token,confirmation:verified.paid?'Payment confirmed.':'Payment capture is pending. Check this order again shortly.'}})
          }catch(error){setError((error as Error).message)}finally{setBusy(false)}
        },modal:{ondismiss:()=>setBusy(false)}}).open()
    }catch(error){setError((error as Error).message);setBusy(false)}
  }
  return <section className="shell section"><PageTitle label="YOUR ORDER" title="Checkout"/>
    {!shop.ready?<p>Loading your bag…</p>:!shop.cart.length?empty:<div className="purchase-grid">
      <form className="panel" onSubmit={submit}><h2>Delivery details</h2><fieldset disabled={busy||Boolean(pending)} className="form-grid">
        {customerFields}<label>Pincode<input name="pincode" required maxLength={6} pattern={pincodePattern} autoComplete="postal-code" title="6-digit Indian pincode"/></label>
        <label className="field-wide">Address<textarea name="address" required minLength={8} maxLength={300} autoComplete="street-address"/></label>
        <label>City<input name="city" required maxLength={80} autoComplete="address-level2"/></label><label>State or Union Territory<input name="state" required maxLength={80} autoComplete="address-level1"/></label>
      </fieldset><div className="form-actions"><Button type="submit" disabled={busy||!config?.online}>{busy?'Preparing checkout…':pending?'Resume payment':'Pay securely'} <ArrowRight size={16}/></Button></div>
      {config&&!config.online&&<p className="checkout-message">Online payment is awaiting store setup. <Link className="accent" to="/cart">Return to your bag</Link> for ordering options.</p>}
      {error&&<p role="alert" className="error checkout-message">{error}</p>}
      </form><aside className="panel stack"><h2>Price estimate</h2><PriceBlock cart={shop.cart}/><p>Final pricing is calculated by the store before payment.</p>{pending&&<p>Order {pending.id}<br/>Private tracking code {pending.token}</p>}</aside>
    </div>}
  </section>
}
function Bulk(){
  const [receipt,setReceipt]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [productId,setProductId]=useState(products[0].id)
  const [whatsAppHref,setWhatsAppHref]=useState<string|null>(null)
  const [method,setMethod]=useState<'form'|'whatsapp'>('form')
  const product=productFor(productId)
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true);setError('');setReceipt('');setWhatsAppHref(null)
    try{
      const form=new FormData(e.currentTarget)
      const file=form.get('artwork') as File
      const quantities=Object.fromEntries(product.sizes.map(s=>[s,Number(form.get('size-'+s))]))
      const quantity=Object.values(quantities).reduce((sum,n)=>sum+n,0)
      if(quantity<1)throw new Error('Enter a quantity for at least one size.')
      const details=Object.fromEntries(['name','email','phone','productId','colour','placement','date','delivery','notes'].map(key=>[key,String(form.get(key)??'')]))
      const payload={...details,quantities}
      if(method==='whatsapp'){
        const url=whatsAppUrl('Hi RBX, I would like a bulk quote.\n'+Object.entries(details).map(([key,value])=>key+': '+value).join('\n')+'\nSizes: '+JSON.stringify(quantities))
        if(!url)throw new Error('WhatsApp is awaiting store setup.')
        setWhatsAppHref(url)
      }else{
        let attachment:null|{data:string;name:string}=null
        if(file?.size){
          if(file.size>8*1024*1024)throw new Error('Artwork must be under 8 MB.')
          const {readArtwork}=await import('./artwork')
          const artwork=await readArtwork(file)
          attachment={data:artwork.original,name:file.name}
        }
        const result=await post<{id:string}>('/bulk',{...payload,attachment})
        setReceipt(result.id)
      }
    }catch(error){setError((error as Error).message)}finally{setBusy(false)}
  }
  return <section className="shell section content-narrow"><PageTitle label="TEAMS & ORGANISATIONS" title="Request a bulk quote">Tell us what you’re printing and when you need it.</PageTitle>
    <form className="panel" onSubmit={submit}><div className="form-grid">{customerFields}
      <label>Garment<select name="productId" value={productId} onChange={e=>setProductId(e.target.value)}>{products.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
      <label>Garment colour<select name="colour" key={productId}>{product.colours.map(c=><option key={c} value={c}>{colours[c as keyof typeof colours].name}</option>)}</select></label>
      <label>Print placement<select name="placement"><option>Front</option><option>Back</option><option>Front and back</option></select></label>
      <div className="field field-wide">Size breakdown<div className="size-inputs">{product.sizes.map(size=><label key={size}>{size}<input type="number" name={'size-'+size} min={0} max={10000} placeholder="0"/></label>)}</div></div>
      <label>Delivery date<input name="date" type="date" required min={new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',dateStyle:'short'}).format(new Date())}/></label><label>Delivery location<input name="delivery" required maxLength={180}/></label>
      <label className="field-wide">Artwork<input name="artwork" type="file" accept=".png,.jpg,.jpeg,.svg,.webp"/></label>
      <label className="field-wide">Requirements<textarea name="notes" rows={4} maxLength={2000}/></label>
    </div><div className="form-actions"><Button type="submit" onClick={()=>setMethod('form')} disabled={busy||Boolean(receipt)}>{busy?'Submitting…':'Submit enquiry'} <ArrowRight size={16}/></Button>{whatsAppUrl('')&&<Button type="submit" variant="outline" disabled={busy} onClick={()=>setMethod('whatsapp')}>Prepare WhatsApp enquiry</Button>}</div>
    {whatsAppHref&&<div className="form-actions"><Button asChild variant="outline"><a href={whatsAppHref} target="_blank" rel="noreferrer">Open WhatsApp and attach artwork <MessageCircle size={16}/></a></Button></div>}
    {error&&<p className="error checkout-message" role="alert">{error}</p>}{receipt&&<p className="success checkout-message" role="status">Enquiry received. Reference {receipt}.</p>}</form>
  </section>
}
export function OrderTimeline({order}:{order:StoreOrder}) {
  return <div className="panel stack"><div><h2>Order {order.id}</h2><p>{dateLabel(order.created_at)} · {money(order.total/100)} · {order.paid?'Paid':'Payment pending'}</p></div>
    <ol className="timeline">{statuses.slice(0,order.status===9?10:9).map((label,i)=>{
      const entry=order.history?.find(item=>item.status===i)
      const done=Boolean(entry)||i===order.status
      return <li key={label} className={done?'done':''}><span>{label}</span>{entry&&<small>{dateLabel(entry.at)}</small>}</li>
    })}</ol>
    {order.shipment?.tracking&&<p>{order.shipment.courier} · Tracking number {order.shipment.tracking}</p>}
  </div>
}
function Tracking(){
  const navigate=useNavigate()
  const {state}=useLocation() as {state:(Access&{confirmation?:string})|null}
  const [params]=useSearchParams()
  const [id,setId]=useState(state?.id ?? params.get('id') ?? '')
  const [token,setToken]=useState(state?.token ?? '')
  const [order,setOrder]=useState<StoreOrder>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function load(id:string,token:string) {
    setBusy(true);setError('')
    try{setOrder(await api<StoreOrder>('/orders/'+encodeURIComponent(id.trim()),{headers:{'x-order-token':token.trim()}}))}
    catch(error){setError((error as Error).message);setOrder(undefined)}
    finally{setBusy(false)}
  }
  useEffect(()=>{if(state)void load(state.id,state.token);else if(params.has('id'))void load(params.get('id')!,'')},[])
  return <section className="shell section content-narrow"><PageTitle label="ORDER SUPPORT" title="Track an order"/><div className="stack">
    {state&&<div className="panel stack"><p role="status">{state.confirmation}</p><p>Keep your order ID and private tracking code for future visits.</p><Button variant="outline" onClick={()=>{navigate('/track',{replace:true,state:null});setToken('')}}>Hide tracking code</Button></div>}
    <form className="panel" onSubmit={e=>{e.preventDefault();void load(id,token)}}><div className="form-grid"><label>Order ID<input value={id} onChange={e=>setId(e.target.value)} required/></label>
      <label>Private tracking code<input value={token} onChange={e=>setToken(e.target.value)} autoComplete="off"/></label></div>
      <div className="form-actions"><Button disabled={busy} type="submit"><Package size={16}/> Look up order</Button></div>{error&&<p role="alert" className="error checkout-message">{error}</p>}</form>
    {order&&<OrderTimeline order={order}/>}
  </div></section>
}
export default function Commerce({page}:{page:string}) {
  if(page==='cart')return <Bag/>
  if(page==='designs')return <Saved/>
  if(page==='checkout')return <Checkout/>
  if(page==='bulk')return <Bulk/>
  return <Tracking/>
}
