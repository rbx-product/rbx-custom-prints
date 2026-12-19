import {lazy,Suspense,useEffect,useState} from 'react'
import {Link,NavLink,Route,Routes,useLocation,useNavigate} from 'react-router-dom'
import {ArrowRight,Menu,MessageCircle,Search,ShoppingBag,UserRound,X} from 'lucide-react'
import {Button} from './button'
import {Catalogue,FAQ,Home,PageTitle,ProductDetails} from './storefront'
import {contactEmail,pagesPreview,products,siteAsset,whatsAppUrl} from './data'
import {useShop} from './store'

const Studio=lazy(()=>import('./studio'))
const Commerce=lazy(()=>import('./commerce'))
const Account=lazy(()=>import('./account'))
const nav=[['/','Home'],['/shop','Shop Garments'],['/studio','Design Studio'],['/bulk','Bulk Orders']]
const policies=[['privacy','Privacy policy'],['terms','Terms and conditions'],['shipping','Shipping policy'],['refunds','Cancellation and refunds']]

function Brand() {
  return <Link to="/" className="brand" aria-label="RBX Custom Prints home"><span className="brand-mark">RBX</span><span className="brand-word">CUSTOM<small>PRINTS</small></span></Link>
}
function Header() {
  const {cart}=useShop()
  const navigate=useNavigate()
  const [search,setSearch]=useState(false)
  const [menu,setMenu]=useState(false)
  const [query,setQuery]=useState('')
  const count=cart.reduce((sum,item)=>sum+item.quantity,0)
  return <header className="site-header"><div className="shell nav-row">
    <Brand/>
    <nav aria-label="Main navigation" className={'nav-links '+(menu?'open':'')}>{nav.filter(([path])=>!pagesPreview||path!='/bulk').map(([path,label])=><NavLink key={path} to={path} end={path==='/'} onClick={()=>{setSearch(false);setMenu(false)}}>{label}</NavLink>)}</nav>
    <div className="nav-icons">
      <button className="icon-button" aria-label={search?'Close search':'Search'} aria-expanded={search} onClick={()=>{setSearch(!search);setMenu(false)}}>{search?<X size={19}/>:<Search size={19}/>}</button>
      {!pagesPreview&&<Link className="icon-button" aria-label="Account" to="/account" onClick={()=>{setMenu(false);setSearch(false)}}><UserRound size={19}/></Link>}
      <Link className="icon-button" aria-label={'Shopping bag, '+count+' items'} to="/cart" onClick={()=>{setMenu(false);setSearch(false)}}><ShoppingBag size={19}/>{count>0&&<span className="count">{count}</span>}</Link>
      <button className="icon-button menu-toggle" aria-label={menu?'Close menu':'Open menu'} aria-expanded={menu} onClick={()=>{setMenu(!menu);setSearch(false)}}>{menu?<X size={21}/>:<Menu size={21}/>}</button>
    </div>
  </div>{search&&<div className="search-bar"><form className="shell" onSubmit={event=>{event.preventDefault();setSearch(false);navigate('/shop?q='+encodeURIComponent(query.trim()))}}><input type="search" autoFocus aria-label="Search garments" placeholder="Search garments" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setSearch(false)}}/><Button type="submit">Search <Search size={15}/></Button></form></div>}</header>
}
function Footer() {
  const message=whatsAppUrl('Hi RBX, I have a question about custom printing.')
  return <footer className="footer"><div className="shell"><div className="footer-grid">
    <div><Brand/><p>Custom apparel and DTF printing<br/>Tamil Nadu, India</p></div>
    <div><h3>Shop</h3><Link to="/shop">All garments</Link><Link to="/studio">Design studio</Link>{!pagesPreview&&<Link to="/bulk">Bulk orders</Link>}<Link to="/size-guide">Size guide</Link></div>
    <div><h3>Support</h3><Link to="/about">About RBX</Link>{!pagesPreview&&<Link to="/contact">Contact us</Link>}<Link to="/faq">FAQs</Link>{!pagesPreview&&<Link to="/track">Track an order</Link>}{message&&<a href={message} target="_blank" rel="noreferrer">WhatsApp</a>}</div>
    <div><h3>Information</h3>{policies.map(([key,label])=><Link to={'/policies/'+key} key={key}>{label}</Link>)}</div>
  </div><div className="footer-base"><span>© {new Date().getFullYear()} RBX Custom Prints</span><span>Custom printed in Tamil Nadu</span></div></div></footer>
}
const measurements=[['S',38,26],['M',40,27],['L',42,28],['XL',44,29],['2XL',46,30]]
function Info({page}:{page:string}) {
  const whatsapp=whatsAppUrl('Hi RBX, I have a question about custom apparel.')
  if(page==='faq')return <section className="shell section content-narrow"><PageTitle label="SUPPORT" title="Frequently asked questions"/><FAQ/></section>
  if(page==='size-guide')return <section className="shell section content-narrow"><PageTitle label="FIT & MEASUREMENTS" title="Size guide">Sample classic tee garment measurements, in inches. Confirm specific garment measurements with RBX before ordering.</PageTitle><div className="panel"><table><thead><tr><th>Size</th><th>Chest circumference</th><th>Body length</th></tr></thead><tbody>{measurements.map(([size,chest,length])=><tr key={size}><th scope="row">{size}</th><td>{chest}″</td><td>{length}″</td></tr>)}</tbody></table></div></section>
  if(page==='about')return <section className="shell section content-narrow"><PageTitle label="TAMIL NADU, INDIA" title="About RBX">RBX Custom Prints creates personalised apparel for individuals, colleges, teams and businesses in Tamil Nadu.</PageTitle><div className="prose-copy"><p>Use the studio to plan a single T-shirt or send us a brief for a larger run. We offer DTF printing on classic tees, heavyweight tees, polos and jerseys.</p><Button asChild><Link to="/studio">Open design studio <ArrowRight size={16}/></Link></Button></div></section>
  if(page==='contact')return <section className="shell section content-narrow"><PageTitle label="SUPPORT" title="Contact RBX">Get help with artwork, garments or an existing order.</PageTitle><div className="panel stack">{contactEmail&&<p>Email <a className="accent" href={'mailto:'+contactEmail}>{contactEmail}</a></p>}{whatsapp&&<div><Button asChild><a href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={17}/> Chat on WhatsApp</a></Button></div>}{!contactEmail&&!whatsapp&&<p>Direct contact details are awaiting store setup.</p>}<Link className="accent" to="/bulk">Request a bulk quote</Link><Link className="accent" to="/track">Look up an order</Link></div></section>
  const policy=policies.find(([key])=>key===page)
  if(!policy)return <Missing/>
  const urls:Record<string,string|undefined>={privacy:import.meta.env.VITE_PRIVACY_URL,terms:import.meta.env.VITE_TERMS_URL,shipping:import.meta.env.VITE_SHIPPING_URL,refunds:import.meta.env.VITE_REFUNDS_URL}
  return <section className="shell section content-narrow"><PageTitle label="STORE INFORMATION" title={policy[1]}/><div className="panel">{/^https:\/\//.test(urls[page]??'')?<a className="accent" href={urls[page]} target="_blank" rel="noreferrer">Read the published policy ↗</a>:<p>This policy is awaiting publication by RBX Custom Prints. <Link className="accent" to="/contact">Contact RBX</Link> for details.</p>}</div></section>
}
function Missing(){
  return <section className="shell section"><PageTitle label="404" title="Page unavailable"/><Button asChild><Link to="/">Back to home <ArrowRight size={16}/></Link></Button></section>
}
function RouteMeta() {
  const {pathname}=useLocation()
  useEffect(()=>{
    const titleMap:Record<string,string>={'/shop':'Shop Garments','/studio':'Design Studio','/bulk':'Bulk Orders','/account':'Account','/cart':'Shopping Bag','/checkout':'Checkout','/track':'Order Tracking','/designs':'Saved Designs','/about':'About','/contact':'Contact','/faq':'FAQs','/size-guide':'Size Guide','/orders':'My Orders','/admin':'Admin','/login':'Sign In','/register':'Register'}
    const product=products.find(p=>pathname==='/products/'+p.id)
    const policy=policies.find(([id])=>pathname==='/policies/'+id)
    const title=product?.name ?? policy?.[1] ?? titleMap[pathname]
    const label=title?title+' | RBX Custom Prints':'RBX Custom Prints | Your Design. Your Rules.'
    document.title=label
    const description=product?.description ?? (title?title+' at RBX Custom Prints. Custom apparel and DTF printing in Tamil Nadu.':'Design your own custom T-shirt. Print one piece or outfit your whole team with RBX Custom Prints, Tamil Nadu.')
    document.querySelector('meta[name=description]')?.setAttribute('content',description)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content',label)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content',description)
    document.querySelector('script[data-product]')?.remove()
    if(product) {
      const script=document.createElement('script')
      script.type='application/ld+json'
      script.dataset.product='true'
      script.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Product',name:product.name,description:product.description,image:location.origin+siteAsset('images/'+product.image+'.webp'),offers:{'@type':'Offer',price:product.price,priceCurrency:'INR',availability:'https://schema.org/'+(product.stock?'InStock':'OutOfStock')}})
      document.head.append(script)
    }
    window.scrollTo(0,0)
  },[pathname])
  return null
}
export function App() {
  const shop=useShop()
  const previewNotice=<section className="shell section"><PageTitle label="WEBSITE PREVIEW" title="Available on the full store">This preview supports browsing garments, creating designs and exporting artwork.</PageTitle><Button asChild><Link to="/studio">Open design studio <ArrowRight size={16}/></Link></Button></section>
  return <><a className="skip-link" href="#main" onClick={event=>{event.preventDefault();document.getElementById('main')?.focus()}}>Skip to content</a><RouteMeta/><Header/>{pagesPreview&&<p className="preview-banner">Website preview · Create and export designs. Online ordering is unavailable here.</p>}<main id="main" tabIndex={-1}><Suspense fallback={<div className="shell section" role="status">Loading…</div>}><Routes>
    <Route path="/" element={<Home/>}/><Route path="/shop" element={<Catalogue/>}/><Route path="/products/:id" element={<ProductDetails/>}/><Route path="/studio" element={<Studio/>}/>
    {['cart','checkout','bulk','designs','track'].map(page=><Route key={page} path={'/'+page} element={pagesPreview&&!['cart','designs'].includes(page)?previewNotice:<Commerce page={page}/>}/>)}
    {['account','login','register','orders','admin'].map(page=><Route key={page} path={'/'+page} element={pagesPreview?previewNotice:<Account page={page}/>}/>)}
    {['about','contact','faq','size-guide'].map(page=><Route key={page} path={'/'+page} element={pagesPreview&&page==='contact'?previewNotice:<Info page={page}/>}/>)}
    {policies.map(([page])=><Route key={page} path={'/policies/'+page} element={<Info page={page}/>}/>)}
    <Route path="*" element={<Missing/>}/>
  </Routes></Suspense></main><Footer/>{shop.notice&&<div className="toast" role="status">{shop.notice}</div>}</>
}
