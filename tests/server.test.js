import {after,before,test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {clampLayer,printBox} from '../shared/geometry.js'
import {effectiveDpi,linePrice} from '../shared/pricing.js'
import {hmac,matchesCaptured,verifiesCheckout} from '../server/payment.js'

process.env.NODE_ENV='test'
for(const key of ['SUPABASE_URL','SUPABASE_SECRET_KEY','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET'])delete process.env[key]
const {app}=await import('../server/index.js')
const [product]=JSON.parse(readFileSync(new URL('../shared/catalogue.json',import.meta.url),'utf8'))
const line={productId:product.id,colour:'ink',size:'M',quantity:1,front:'a4',back:'a4'}
let server,base
before(async()=>{
  server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  base='http://127.0.0.1:'+server.address().port+'/api'
})
after(async()=>{
  server.close()
  await once(server,'close')
})
const post=(path,data)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})

test('quote includes front and back printing, rejects tampering, and checks combined stock',async()=>{
  const response=await post('/quote',{items:[line]})
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.deepEqual(await response.json(),{
    lines:[{garment:299,print:275,discount:0,total:57400}],
    subtotal:57400,shipping:6900,tax:0,total:64300
  })
  assert.equal((await post('/quote',{items:[{...line,price:1}]})).status,400)
  assert.equal((await post('/quote',{items:[{...line,colour:'invalid'}]})).status,400)
  assert.equal((await post('/quote',{items:[{...line,quantity:75},{...line,quantity:75}]})).status,409)
})

test('retail and bulk prices use whole paise',()=>{
  assert.equal(linePrice({...product,price:123.45},{...line,quantity:3}).total,119535)
  assert.deepEqual(linePrice(product,{...line,quantity:25}),{garment:299,print:275,discount:143500,total:1291500})
})

test('print layer stays within area even when rotated and oversized',()=>{
  const box=printBox('chest','front')
  const layer=clampLayer({x:-100,y:999,width:200,height:150,rotation:45,fontSize:30},box)
  const radians=layer.rotation*Math.PI/180
  const bound=(layer.width*Math.cos(radians)+layer.height*Math.sin(radians))/2
  assert.ok(layer.x-bound>=box.x-.00001)
  assert.ok(layer.y+bound<=box.y+box.height+.00001)
  assert.ok(layer.fontSize<30)
  assert.equal(effectiveDpi(2480,121.8,121.8,21),300)
})

test('payments require a valid signature and exact captured amount, currency and order',()=>{
  const secret='test-secret'
  const order={provider_order:'order_local',total:64300}
  const payment={id:'pay_local',order_id:'order_local',amount:64300,currency:'INR',status:'captured'}
  const signature=hmac('order_local|pay_local',secret)
  assert.equal(verifiesCheckout(order.provider_order,payment.id,signature,secret),true)
  assert.equal(verifiesCheckout('order_other',payment.id,signature,secret),false)
  assert.equal(verifiesCheckout(order.provider_order,payment.id,'z'.repeat(64),secret),false)
  assert.equal(matchesCaptured(payment,order),true)
  for(const change of [{amount:1},{currency:'USD'},{status:'authorized'},{order_id:'order_other'}]){
    assert.equal(matchesCaptured({...payment,...change},order),false)
  }
})

test('unconfigured backend leaves payments closed and requires administrator identity',async()=>{
  const config=await fetch(base+'/config')
  assert.equal((await config.json()).online,false)
  assert.equal((await post('/orders',{items:[line]})).status,503)
  assert.equal((await fetch(base+'/admin')).status,401)
})
