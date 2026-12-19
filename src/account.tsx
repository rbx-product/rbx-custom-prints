import {useEffect,useState,type FormEvent} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {ArrowRight,Download,LogOut} from 'lucide-react'
import type {Session} from '@supabase/supabase-js'
import {api,auth,dateLabel,post,type StoreOrder} from './api'
import {Button} from './button'
import {PageTitle} from './storefront'
import {money} from '../shared/pricing.js'
import {download,statuses} from './data'

type Profile={full_name:string,phone:string}
type Address={id:string,recipient:string,address:string,city:string,state:string,pincode:string}
function SignIn({register}:{register:boolean}) {
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const navigate=useNavigate()
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!auth)return
    const form=new FormData(event.currentTarget)
    const credentials={email:String(form.get('email')),password:String(form.get('password'))}
    setError('');setMessage('');setBusy(true)
    try{
      const result=register?await auth.auth.signUp({...credentials,options:{emailRedirectTo:location.origin+'/account'}}):await auth.auth.signInWithPassword(credentials)
      if(result.error)throw result.error
      if(result.data.session)navigate('/account')
      else setMessage('Check your email for a link to confirm your account.')
    }catch(error){setError((error as Error).message)}finally{setBusy(false)}
  }
  return <section className="shell section content-narrow"><PageTitle label="YOUR ACCOUNT" title={register?'Create an account':'Sign in'}/>
    {!auth?<div className="panel"><p>Customer authentication is awaiting store setup.</p></div>:
    <form className="panel stack" onSubmit={submit}><label className="field">Email<input name="email" type="email" required autoComplete="email"/></label>
      <label className="field">Password<input name="password" type="password" required minLength={register?8:1} autoComplete={register?'new-password':'current-password'}/></label>
      <div><Button type="submit" disabled={busy}>{register?'Register':'Sign in'} <ArrowRight size={16}/></Button></div>
      {message&&<p className="success" role="status">{message}</p>}{error&&<p className="error" role="alert">{error}</p>}
      <p>{register?'Already registered?':'New to RBX?'} <Link className="accent" to={register?'/login':'/register'}>{register?'Sign in':'Create an account'}</Link></p>
    </form>}
  </section>
}
function CustomerProfile({session}:{session:Session}) {
  const [profile,setProfile]=useState<Profile>({full_name:'',phone:''})
  const [addresses,setAddresses]=useState<Address[]>([])
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  useEffect(()=>{
    if(!auth)return
    void auth.from('customer_profiles').select('full_name,phone').eq('user_id',session.user.id).maybeSingle().then(({data,error})=>{if(error)setError(error.message);else if(data)setProfile(data)})
    void auth.from('addresses').select('id,recipient,address,city,state,pincode').then(({data,error})=>{if(error)setError(error.message);else setAddresses(data)})
  },[session.user.id])
  async function save(e:FormEvent){
    e.preventDefault()
    const {error}=await auth!.from('customer_profiles').upsert({user_id:session.user.id,...profile})
    setError(error?.message??'');setMessage(error?'':'Profile saved.')
  }
  async function add(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=e.currentTarget
    const value=Object.fromEntries(new FormData(form))
    const {data,error}=await auth!.from('addresses').insert({...value,user_id:session.user.id}).select('id,recipient,address,city,state,pincode').single()
    setError(error?.message??'')
    if(data){setAddresses(current=>[...current,data]);form.reset()}
  }
  return <section className="shell section content-narrow"><PageTitle label="YOUR ACCOUNT" title="My account">{session.user.email}</PageTitle>
    <div className="form-actions account-links"><Button asChild variant="outline"><Link to="/orders">My orders</Link></Button><Button asChild variant="outline"><Link to="/designs">Saved designs</Link></Button><Button variant="ghost" onClick={()=>auth!.auth.signOut()}><LogOut size={16}/> Sign out</Button></div>
    <div className="stack"><form className="panel stack" onSubmit={save}><h2>Personal details</h2><div className="form-grid">
      <label>Name<input value={profile.full_name} maxLength={100} onChange={e=>setProfile({...profile,full_name:e.target.value})}/></label>
      <label>Mobile number<input type="tel" pattern="[6-9][0-9]{9}" value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></label>
      </div><div><Button type="submit">Save profile</Button></div></form>
      <form className="panel stack" onSubmit={add}><h2>Delivery addresses</h2>
        {addresses.map(address=><div className="address-row" key={address.id}><p>{address.recipient} · {address.address}, {address.city}, {address.state} {address.pincode}</p><Button variant="ghost" type="button" onClick={async()=>{const {error}=await auth!.from('addresses').delete().eq('id',address.id); if(error)setError(error.message);else setAddresses(list=>list.filter(row=>row.id!==address.id))}}>Remove</Button></div>)}
        <div className="form-grid"><label>Recipient<input name="recipient" required maxLength={100}/></label><label>Pincode<input name="pincode" required pattern="[1-9][0-9]{5}"/></label>
        <label className="field-wide">Address<input name="address" required maxLength={300}/></label><label>City<input name="city" required maxLength={80}/></label><label>State<input name="state" required maxLength={80}/></label></div>
        <div><Button type="submit">Add address</Button></div></form>
      {error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}
    </div>
  </section>
}
function Orders(){
  const [orders,setOrders]=useState<StoreOrder[]>()
  const [error,setError]=useState('')
  useEffect(()=>{api<StoreOrder[]>('/orders').then(setOrders).catch(error=>setError(error.message))},[])
  return <section className="shell section content-narrow"><PageTitle label="YOUR ACCOUNT" title="My orders"/>
    {error&&<p className="error" role="alert">{error}</p>}
    {!error&&!orders&&<p>Loading orders…</p>}{orders?.length===0&&<p>You haven’t placed an order with this account.</p>}
    <div className="stack">{orders?.map(order=><article className="panel order-row" key={order.id}><div><h2>{order.id}</h2><p>{dateLabel(order.created_at)} · {statuses[order.status]} · {money(order.total/100)}</p></div><Button asChild variant="outline"><Link to={'/track?id='+order.id}>Track</Link></Button></article>)}</div>
  </section>
}
type AdminData={orders:StoreOrder[],bulk:{id:string,details:Record<string,unknown>,attachment?:string,status:string,quote?:{amount:number,notes:string,advance:number}}[],products:{id:string,data:{name:string,price:number,stock:number},active:boolean}[],expenses:{id:string,category:string,amount:number,notes:string}[]}
function Admin(){
  const [data,setData]=useState<AdminData>()
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [month,setMonth]=useState(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit'}).format(new Date()))
  async function refresh(){setData(await api<AdminData>('/admin'))}
  useEffect(()=>{refresh().catch(error=>setError(error.message))},[])
  async function mutate(path:string,e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const input=Object.fromEntries(new FormData(e.currentTarget))
    setError('');setMessage('')
    try{await post(path,input);await refresh();setMessage('Changes saved.')}catch(error){setError((error as Error).message)}
  }
  async function files(id:string) {
    try {
      const list=await api<{name:string,url:string}[]>('/admin/orders/'+id+'/assets')
      setFileList(list)
      setMessage(list.length?'Production downloads are available below.':'This order has no customised artwork.')
    }catch(error){setError((error as Error).message)}
  }
  async function report() {
    try {
      const {csv}=await api<{csv:string}>('/admin/report?month='+encodeURIComponent(month))
      download(new Blob([csv],{type:'text/csv'}),'rbx-'+month+'.csv')
    }catch(error){setError((error as Error).message)}
  }
  const [fileList,setFileList]=useState<{name:string,url:string}[]>([])
  const paidOrders=data?.orders.filter(o=>o.paid)??[]
  const revenue=paidOrders.reduce((sum,row)=>sum+row.total,0)
  const costs=data?.expenses.reduce((sum,row)=>sum+row.amount,0)??0
  return <section className="shell section"><PageTitle label="PRODUCTION & OPERATIONS" title="Admin dashboard"/>
    <div role="status">{message&&<p className="success">{message}</p>}</div>{error&&<p role="alert" className="error">{error}</p>}
    {data&&<div className="stack">
      <div className="step-grid">{[['Sales recorded',money(revenue/100)],['Orders in view',data.orders.length],['Costs recorded',money(costs/100)],['Estimated profit',money((revenue-costs)/100)],['Pending bulk enquiries',data.bulk.filter(b=>b.status==='new').length],['Low-stock products',data.products.filter(p=>p.active&&p.data.stock<15).length]].map(([label,value])=><div className="panel" key={label}><p>{label}</p><strong className="price">{value}</strong></div>)}</div>
      {!!fileList.length&&<section className="panel"><h2>Production files</h2><ul>{fileList.map(file=><li key={file.name}><a className="accent" href={file.url}>{file.name}</a></li>)}</ul></section>}
      <section className="panel stack"><h2>Order queue</h2>{!data.orders.length&&<p>No orders received.</p>}{data.orders.map(order=><form className="panel stack" key={order.id} onSubmit={e=>mutate('/admin/orders/'+order.id,e)}>
        <p>{order.id} · {order.customer?.name} · {order.customer?.email} · {money(order.total/100)} · {order.paid?'Paid':'Unpaid'}</p>
        <div className="form-grid"><label>Status<select name="status" defaultValue={order.status}>{statuses.map((label,id)=><option value={id} disabled={id===1&&order.status!==1 || id>1&&id<9&&!order.paid} key={label}>{label}</option>)}</select></label>
        <label>Courier<input name="courier" defaultValue={order.shipment?.courier} maxLength={80}/></label><label>Tracking number<input name="tracking" defaultValue={order.shipment?.tracking} maxLength={100}/></label><label>Production note<input name="note" maxLength={400}/></label></div>
        <div className="form-actions"><Button type="submit">Save order</Button><Button type="button" variant="outline" onClick={()=>files(order.id)}><Download size={16}/> Production files</Button></div></form>)}</section>
      <section className="panel stack"><h2>Bulk enquiries</h2>{!data.bulk.length&&<p>No bulk enquiries received.</p>}{data.bulk.map(row=><form className="panel stack" key={row.id} onSubmit={e=>mutate('/admin/bulk/'+row.id,e)}>
        <h3>{row.id}</h3><p>{Object.entries(row.details).map(([key,value])=>key+': '+(typeof value==='object'?JSON.stringify(value):String(value))).join(' · ')}</p>
        {row.attachment&&<div><Button variant="outline" type="button" onClick={async()=>{try{const {url}=await api<{url:string}>('/admin/bulk/'+row.id+'/asset');location.assign(url)}catch(error){setError((error as Error).message)}}}>Download artwork</Button></div>}
        <div className="form-grid"><label>Stage<select name="status" defaultValue={row.status}>{['new','quoted','approved','declined'].map(status=><option key={status}>{status}</option>)}</select></label>
        <label>Quote (₹)<input name="amount" type="number" min="0" step=".01" required defaultValue={(row.quote?.amount??0)/100}/></label>
        <label>Advance received (₹)<input name="advance" type="number" min="0" step=".01" required defaultValue={(row.quote?.advance??0)/100}/></label>
        <label>Quote notes<input name="notes" maxLength={500} defaultValue={row.quote?.notes}/></label></div><p>Balance {money(((row.quote?.amount??0)-(row.quote?.advance??0))/100)}</p><div><Button type="submit">Save quotation</Button></div>
      </form>)}</section>
      <section className="panel stack"><h2>Catalogue and stock</h2>{data.products.map(row=><form key={row.id} className="panel stack" onSubmit={e=>mutate('/admin/products/'+row.id,e)}><h3>{row.data.name}</h3><div className="form-grid">
        <label>Base price (₹)<input name="price" type="number" min="0" max="100000" step=".01" defaultValue={row.data.price} required/></label>
        <label>Stock<input name="stock" type="number" min="0" max="100000" defaultValue={row.data.stock} required/></label>
        <label>Availability<select name="active" defaultValue={String(row.active)}><option value="true">Active</option><option value="false">Inactive</option></select></label></div>
        <div><Button type="submit">Save garment</Button></div></form>)}</section>
      <section className="panel stack"><h2>Expenses and reports</h2><form className="stack" onSubmit={e=>mutate('/admin/expenses',e)}><div className="form-grid">
        <label>Category<select name="category">{['Garments','DTF transfers','Packaging','Electricity','Shipping','Marketing','Machinery','Gateway fees','Other'].map(item=><option key={item}>{item}</option>)}</select></label>
        <label>Amount (₹)<input name="amount" type="number" step=".01" min=".01" max="10000000" required/></label><label className="field-wide">Notes<input name="notes" maxLength={300}/></label></div><div><Button type="submit">Record expense</Button></div></form>
        <div className="form-actions"><label className="field">Report month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><Button variant="outline" onClick={report}><Download size={16}/> Export monthly CSV</Button></div>
      </section>
    </div>}
  </section>
}
export default function Account({page}:{page:string}) {
  const [session,setSession]=useState<Session|null|undefined>(auth?undefined:null)
  useEffect(()=>{
    if(!auth)return
    const {data}=auth.auth.onAuthStateChange((_,value)=>setSession(value))
    return ()=>data.subscription.unsubscribe()
  },[])
  if(page==='login'||page==='register')return <SignIn key={page} register={page==='register'}/>
  if(session===undefined)return <div className="shell section">Checking your account…</div>
  if(!session)return <section className="shell section content-narrow"><PageTitle label="YOUR ACCOUNT" title={page==='admin'?'Administrator sign-in':'Your account'}/><div className="form-actions"><Button asChild><Link to="/login">Sign in</Link></Button>{page!=='admin'&&<Button variant="outline" asChild><Link to="/register">Create an account</Link></Button>}</div></section>
  if(page==='orders')return <Orders/>
  if(page==='admin')return <Admin/>
  return <CustomerProfile session={session}/>
}
