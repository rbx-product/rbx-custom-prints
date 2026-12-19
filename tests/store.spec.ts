import {expect,test,type Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'

const orderId='9c20c0ea-d628-4e5b-a174-b89ca6545832'
const token='private-tracking-code'
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="30" fill="#ff6a37"/></svg>')
const amount=64300

async function openStudio(page:Page) {
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'YOUR DESIGN. YOUR RULES.'})).toBeVisible()
  await page.getByRole('link',{name:'Create your own T-shirt'}).click()
  await expect(page.getByRole('heading',{name:'Design studio'})).toBeVisible()
  await expect(page.locator('canvas').first()).toBeVisible()
}
async function downloadFrom(page:Page,name:string) {
  const event=page.waitForEvent('download')
  await page.getByRole('button',{name,exact:true}).click()
  const download=await event
  return readFile((await download.path())!)
}
test('design, export, restore and order a two-sided garment',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/api/catalogue',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,json:{...await response.json(),whatsapp:'919000000000'}})
  })
  await openStudio(page)
  await page.getByRole('button',{name:'Add text',exact:true}).click()
  await page.getByRole('textbox',{name:'Text',exact:true}).fill('வணக்கம்')
  await page.getByRole('combobox',{name:'Font',exact:true}).selectOption('Noto Sans Tamil')
  await page.getByRole('button',{name:'Duplicate layer',exact:true}).click()
  await expect(page.locator('.layer-list button')).toHaveCount(2)
  await page.getByRole('button',{name:'Undo',exact:true}).click()
  await expect(page.locator('.layer-list button')).toHaveCount(1)
  await page.getByRole('button',{name:'Redo',exact:true}).click()
  await expect(page.locator('.layer-list button')).toHaveCount(2)
  await page.getByRole('button',{name:'Undo',exact:true}).click()
  await page.getByRole('button',{name:'வணக்கம்',exact:true}).click()
  const position=page.getByRole('slider',{name:'Vertical position'})
  const startingY=Number(await position.inputValue())
  await position.press('ArrowDown')
  expect(Number(await position.inputValue())).toBeLessThan(startingY)
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('invalid')})
  await expect(page.getByRole('alert')).toContainText('Choose a valid PNG')
  await page.locator('input[type=file]').setInputFiles({name:'logo.svg',mimeType:'image/svg+xml',buffer:svg})
  await expect(page.getByRole('button',{name:'logo.svg',exact:true})).toBeVisible()
  await expect(page.locator('.price-panel')).toContainText('₹574')

  const png=await downloadFrom(page,'Back print PNG')
  const metadata=await sharp(png).metadata()
  expect(metadata.width).toBeCloseTo(2480,-1)
  expect(metadata.height).toBeCloseTo(3508,-1)
  expect(metadata.hasAlpha).toBe(true)
  expect(metadata.density).toBe(300)
  const {data,info}=await sharp(png).raw().toBuffer({resolveWithObject:true})
  expect(data[3]).toBe(0)
  expect(data[((Math.floor(info.height/2)*info.width+Math.floor(info.width/2))*info.channels)+3]).toBeGreaterThan(240)
  const designPackage=JSON.parse((await downloadFrom(page,'Download design package')).toString('utf8'))
  expect(designPackage.design.layers.front[0].text).toBe('வணக்கம்')
  expect(designPackage.design.layers.back[0].fileName).toBe('logo.svg')
  expect(designPackage.dimensions.back).toEqual({widthCm:21,heightCm:29.7,dpi:300})
  expect(designPackage.previews.front).toMatch(/^data:image\/png/)

  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByRole('status')).toContainText('Design saved')
  await page.reload()
  await page.getByRole('link',{name:'Saved designs',exact:true}).first().click()
  await page.getByRole('link',{name:'Resume design'}).click()
  await expect(page.getByRole('button',{name:'வணக்கம்'})).toBeVisible()
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await expect(page.getByRole('button',{name:'logo.svg',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Add to bag'}).click()
  await expect(page.getByRole('heading',{name:'Shopping bag'})).toBeVisible()
  await expect(page.getByRole('link',{name:'Edit design'})).toBeVisible()
  await expect(page.locator('.checkout-prices')).toContainText('₹643')
  const handoff=JSON.parse((await downloadFrom(page,'Download design package')).toString('utf8'))
  expect(handoff[0].sides.map((side:{print:string})=>Boolean(side.print))).toEqual([true,true])
  const message=new URL((await page.getByRole('link',{name:'Order on WhatsApp'}).getAttribute('href'))!)
  expect(message.origin).toBe('https://wa.me')
  expect(message.pathname).toBe('/919000000000')
  expect(message.searchParams.get('text')).toContain('front Standard A4, back Standard A4')

  const uploaded:string[]=[]
  let dismissed=false
  let paid=false
  await page.route('**/api/config',route=>route.fulfill({json:{online:true}}))
  await page.route('https://checkout.razorpay.com/v1/checkout.js',route=>route.fulfill({
    contentType:'application/javascript',
    body:`window.Razorpay=class{
      constructor(options){this.options=options}
      open(){
        if(this.options.prefill.email!=='customer@example.test'||this.options.prefill.contact!=='9000000000')throw new Error('Customer prefill was lost');
        const firstOpen=!window.rbxPaymentRetried;
        window.rbxPaymentRetried=true;
        const button=document.createElement('button');
        button.textContent=firstOpen?'Close test payment':'Confirm test payment';
        document.querySelector('main').prepend(button);
        button.onclick=()=>{
          button.remove();
          if(firstOpen)this.options.modal.ondismiss();
          else this.options.handler({razorpay_order_id:'order_test',razorpay_payment_id:'pay_test',razorpay_signature:'test'});
        };
      }
    }`
  }))
  await page.route('**/api/orders',async route=>{
    const payload=route.request().postDataJSON()
    expect(payload.customer.pincode).toBe('600001')
    expect(payload.items).toEqual([{productId:'classic-tee',colour:'ink',size:'M',quantity:1,front:'a4',back:'a4'}])
    expect(dismissed).toBe(false)
    await route.fulfill({status:201,json:{id:orderId,token}})
  })
  await page.route('**/api/orders/'+orderId+'/**',async route=>{
    const end=new URL(route.request().url()).pathname.split('/').at(-1)!
    expect(route.request().headers()['x-order-token']).toBe(token)
    if(end==='payment'){
      expect(uploaded).toHaveLength(6)
      expect(uploaded).toEqual(expect.arrayContaining(['design.json','front-preview.png','back-preview.png','front-print.png','back-print.png','back-original-0']))
      await route.fulfill({json:{key:'rzp_test_mock',order_id:'order_test',amount}})
    }else if(end==='verify'){
      expect(route.request().postDataJSON().razorpay_payment_id).toBe('pay_test')
      paid=true
      await route.fulfill({json:{paid:true}})
    }else{
      uploaded.push(end)
      await route.fulfill({json:{uploaded:true}})
    }
  })
  await page.route('**/api/orders/'+orderId,route=>{
    expect(route.request().headers()['x-order-token']).toBe(token)
    return route.fulfill({json:{id:orderId,status:1,paid,total:amount,created_at:'2026-12-18T05:00:00Z',history:[{status:1,at:'2026-12-18T05:00:00Z'}]}})
  })
  await page.getByRole('link',{name:'Continue to checkout'}).click()
  await page.getByLabel('Name',{exact:true}).fill('Test Customer')
  await page.getByLabel('Email',{exact:true}).fill('customer@example.test')
  await page.getByLabel('Mobile number').fill('9000000000')
  await page.getByLabel('Pincode').fill('123')
  await page.getByLabel('Address',{exact:true}).fill('Example Road, Floor 1')
  await page.getByLabel('City').fill('Chennai')
  await page.getByLabel('State or Union Territory').fill('Tamil Nadu')
  expect(await page.getByLabel('Pincode').evaluate(input=>(input as HTMLInputElement).checkValidity())).toBe(false)
  await page.getByLabel('Pincode').fill('600001')
  await page.getByRole('button',{name:'Pay securely'}).click()
  await page.getByRole('button',{name:'Close test payment'}).click()
  dismissed=true
  await page.getByRole('button',{name:'Resume payment'}).click()
  await page.getByRole('button',{name:'Confirm test payment'}).click()
  await expect(page.getByRole('heading',{name:'Track an order'})).toBeVisible()
  await expect(page.getByText('Payment confirmed.',{exact:true})).toBeVisible()
  await expect(page.locator('.timeline .done')).toContainText('Payment confirmed')
  await page.getByRole('link',{name:'Shopping bag, 0 items'}).click()
  await expect(page.getByText('Your bag is empty.')).toBeVisible()
  expect(errors).toEqual([])
})

test('shop search, garment preview, and checkout availability',async({page})=>{
  const missing:string[]=[]
  page.on('response',response=>{if(response.status()===404&&response.url().includes('/images/'))missing.push(response.url())})
  await page.goto('/')
  await page.getByRole('button',{name:'Search',exact:true}).click()
  await page.getByRole('searchbox',{name:'Search garments'}).fill('polo')
  await page.getByRole('button',{name:'Search',exact:true}).click()
  await expect(page.locator('.product-card')).toHaveCount(1)
  await page.getByRole('link',{name:'View Classic Piqué Polo'}).click()
  await page.getByRole('link',{name:'Customise this garment'}).click()
  await expect(page.getByRole('combobox',{name:'Garment',exact:true})).toHaveValue('pique-polo')
  await page.getByRole('button',{name:'Add text',exact:true}).click()
  await page.getByRole('button',{name:'Add to bag'}).click()
  await page.getByRole('link',{name:'Continue to checkout'}).click()
  await expect(page.getByText(/Online payment is awaiting store setup/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Pay securely'})).toBeDisabled()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(missing).toEqual([])
})
