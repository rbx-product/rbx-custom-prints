import {useState} from 'react'
import {Link,useSearchParams,useParams} from 'react-router-dom'
import {ArrowRight, ArrowUpRight, Check, ChevronDown, ImagePlus, Layers3, PackageCheck, PenTool, Printer, Shirt, Truck, Users} from 'lucide-react'
import {money,colours,areas} from '../shared/pricing.js'
import {pagesPreview,products,siteAsset,type Product,type Colour} from './data'
import {Button} from './button'

export function Eyebrow({children}:{children:React.ReactNode}) {
  return <span className="eyebrow"><span/>{children}</span>
}
export function ProductCard({product}:{product:Product}) {
  return <article className="product-card">
    <Link className={'product-photo '+product.image} to={'/products/'+product.id} aria-label={'View '+product.name}>
      <img src={siteAsset('images/'+product.image+'.webp')} alt={product.name} loading="lazy" width="560" height="410"/>
      <span>{product.gsm} GSM</span><ArrowUpRight size={18} className="product-arrow"/>
    </Link>
    <div className="product-line"><Link to={'/products/'+product.id}>{product.name}</Link><span>{money(product.price)}</span></div>
    <div className="product-foot"><span>{product.fabric}</span><div className="swatches" aria-label="Available colours">{product.colours.map(colour=><i key={colour} title={colours[colour as Colour].name} style={{background:colours[colour as Colour].hex}}/>)}</div></div>
  </article>
}
const steps = [
  {icon:Shirt,title:'Pick your garment',text:'Choose the fit, fabric and colour that work for your design.'},
  {icon:PenTool,title:'Make it yours',text:'Upload artwork or add text. Preview your print as you design.'},
  {icon:PackageCheck,title:'We print and deliver',text:'We review your artwork, print your order and ship it to you.'}
]
export function Home() {
  return <>
    <section className="hero">
      <img className="hero-photo" src={siteAsset('images/hero.webp')} alt="Oversized charcoal T-shirt with an original tiger back print" fetchPriority="high" />
      <div className="hero-shade"/>
      <div className="shell hero-content"><Eyebrow>CUSTOM APPAREL · TAMIL NADU</Eyebrow>
        <h1>YOUR DESIGN.<br/><em>YOUR RULES.</em></h1>
        <p>Premium tees, printed your way. Create a one-off design or kit out your whole crew.</p>
        <div className="hero-actions"><Button asChild><Link to="/studio">Create your own T-shirt <ArrowRight size={17}/></Link></Button><Button asChild variant="outline"><Link to="/shop">Explore garments <ArrowUpRight size={16}/></Link></Button></div>
      </div>
      <span className="hero-caption"><i/> OVERSIZED HEAVYWEIGHT / 240 GSM</span>
    </section>
    <section className="promise-row" aria-label="Printing services"><div className="shell promises">
      {[[Printer,'Premium DTF printing'],[Shirt,'From 1 piece'],[Truck,'Delivery across India'],[Users,'Bulk orders welcome']].map(([Icon,label])=>{const Feature=Icon as typeof Shirt;return <span key={String(label)}><Feature size={19} strokeWidth={1.6}/>{String(label)}</span>})}
    </div></section>
    <section className="section shell"><div className="section-heading"><div><Eyebrow>THE COLLECTION</Eyebrow><h2>Start with a blank.</h2><p>Pick a garment. We’ll print what makes it yours.</p></div><Link className="text-link" to="/shop">View all garments <ArrowUpRight size={17}/></Link></div>
      <div className="product-grid">{products.map(product=><ProductCard key={product.id} product={product}/>)}</div>
    </section>
    <section className="process"><div className="shell section"><Eyebrow>HOW IT WORKS</Eyebrow><h2>From idea to print.</h2><div className="step-grid">{steps.map(({icon:Icon,title,text},i)=><article key={title}><span className="step-no">0{i+1}</span><Icon size={24}/><h3>{title}</h3><p>{text}</p></article>)}</div></div></section>
    {!pagesPreview&&<section className="section shell"><div className="bulk-banner"><div><Eyebrow>TEAMS, COLLEGES & BUSINESSES</Eyebrow><h2>Outfit the whole crew.</h2><p>Get a quote for event merchandise, uniforms or team apparel.</p></div><Button asChild><Link to="/bulk">Request a bulk quote <ArrowRight size={17}/></Link></Button></div></section>}
    <section className="shell section faq-home"><div><Eyebrow>GOOD TO KNOW</Eyebrow><h2>Common questions.</h2></div><FAQ/></section>
  </>
}

export function PageTitle({label,title,children}:{label:string,title:string,children?:React.ReactNode}) {
  return <header className="page-title"><Eyebrow>{label}</Eyebrow><h1>{title}</h1>{children && <p>{children}</p>}</header>
}
export function Catalogue() {
  const [params,setParams] = useSearchParams()
  const query=params.get('q') ?? ''
  const [category,setCategory]=useState('')
  const [colour,setColour]=useState('')
  const [size,setSize]=useState('')
  const [gsm,setGsm]=useState('')
  const [price,setPrice]=useState('')
  const [stock,setStock]=useState(false)
  const result=products.filter(p=>[p.name,p.category,p.fabric].join(' ').toLowerCase().includes(query.toLowerCase()) &&
    (!category || category===p.category) && (!colour || p.colours.includes(colour)) &&
    (!size || p.sizes.includes(size)) && (!gsm || p.gsm===Number(gsm)) && (!price || p.price<=Number(price)) && (!stock || p.stock>0))
  return <section className="shell section"><PageTitle label="THE COLLECTION" title="Shop garments">Choose a blank canvas for your next print.</PageTitle>
    <div className="filters">
      <input aria-label="Search garments" placeholder="Search garments" value={query} onChange={e=>setParams(e.target.value?{q:e.target.value}:{},{replace:true})}/>
      <select aria-label="Category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All fits</option>{products.map(p=><option key={p.category}>{p.category}</option>)}</select>
      <select aria-label="Colour" value={colour} onChange={e=>setColour(e.target.value)}><option value="">All colours</option>{Object.entries(colours).map(([key,value])=><option key={key} value={key}>{value.name}</option>)}</select>
      <select aria-label="Size" value={size} onChange={e=>setSize(e.target.value)}><option value="">All sizes</option>{products[0].sizes.map(s=><option key={s}>{s}</option>)}</select>
      <select aria-label="Fabric weight" value={gsm} onChange={e=>setGsm(e.target.value)}><option value="">All GSM</option>{products.map(p=><option value={p.gsm} key={p.gsm}>{p.gsm} GSM</option>)}</select>
      <select aria-label="Maximum price" value={price} onChange={e=>setPrice(e.target.value)}><option value="">Any price</option><option value="350">Up to ₹350</option><option value="400">Up to ₹400</option><option value="450">Up to ₹450</option></select>
      <label className="check"><input type="checkbox" checked={stock} onChange={e=>setStock(e.target.checked)}/> In stock</label>
    </div>
    <p className="results">{result.length} {result.length===1?'garment':'garments'}</p>
    {result.length ? <div className="product-grid">{result.map(p=><ProductCard key={p.id} product={p}/>)}</div> : <p>No garments match those filters.</p>}
  </section>
}
export function ProductDetails() {
  const {id}=useParams()
  const product=products.find(p=>p.id===id)
  if (!product) return <section className="shell section"><PageTitle label="GARMENTS" title="Garment unavailable"/><Link to="/shop">Browse garments <ArrowRight size={16}/></Link></section>
  return <section className="shell section"><Link className="back-link" to="/shop">← All garments</Link><div className="detail-grid">
    <img src={siteAsset('images/'+product.image+'.webp')} alt={product.name}/>
    <div><PageTitle label={product.category.toUpperCase()} title={product.name}>{product.description}</PageTitle>
      <strong className="price">{money(product.price)}</strong><p className="muted">Base price · printing calculated in the studio</p>
      <dl className="product-spec"><dt>Fabric</dt><dd>{product.fabric} · {product.gsm} GSM</dd><dt>Colours</dt><dd>{product.colours.map(c=>colours[c as Colour].name).join(', ')}</dd><dt>Sizes</dt><dd>{product.sizes.join(', ')} · <Link className="accent" to="/size-guide">Size guide</Link></dd><dt>Print areas</dt><dd>{product.areas.map(a=>areas[a as keyof typeof areas].name).join(', ')} {product.back && '· front and back'}</dd><dt>Availability</dt><dd><Check size={15}/> {product.stock?'In stock':'Out of stock'}</dd></dl>
      {product.stock>0?<Button asChild><Link to={'/studio?product='+product.id}>Customise this garment <ArrowRight size={17}/></Link></Button>:<Button disabled>Out of stock</Button>}
    </div>
  </div></section>
}
const questions = [
  ['Can I order just one T-shirt?', 'Yes. Use the design studio to customise a single garment or increase the quantity for a group.'],
  ['What artwork can I upload?', 'Upload PNG, JPG, SVG or WebP. A transparent PNG works well for logos. The studio estimates effective resolution at the selected print size.'],
  ['Can I print on the front and back?', 'Yes, on garments that support both sides. Switch between Front and Back in the studio to edit each print independently.'],
  ['Can I use Tamil text?', 'Yes. Choose the Tamil font family in the studio and enter your text using a Tamil keyboard.'],
  ['Do you handle bulk orders?', 'Yes. Send your garment, artwork, size breakdown and delivery date through the bulk quote form.']
]
export function FAQ() {
  return <div className="faq-list">{questions.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={18}/></summary><p>{a}</p></details>)}</div>
}
export const serviceIcons = {ImagePlus,Layers3}
