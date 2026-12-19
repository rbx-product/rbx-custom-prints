import {createClient} from '@supabase/supabase-js'
import {configureWhatsApp,pagesPreview,products} from './data'
import {defaultRules} from '../shared/pricing.js'

const url=import.meta.env.VITE_SUPABASE_URL
const anon=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const auth=!pagesPreview && url && anon ? createClient(url,anon) : null
const apiRoot=(import.meta.env.VITE_API_URL ?? '').replace(/\/$/,'')
export async function api<T>(path:string, options:RequestInit={}):Promise<T> {
  const token=(await auth?.auth.getSession())?.data.session?.access_token
  const headers=new Headers(options.headers)
  if(options.body && !headers.has('content-type'))headers.set('Content-Type','application/json')
  if(token)headers.set('Authorization','Bearer '+token)
  const response=await fetch(apiRoot+'/api'+path,{...options,headers,cache:'no-store'})
  const data=await response.json().catch(()=>null)
  if(!response.ok || !data)throw new Error(data?.error || 'The store service is unavailable. Please try again.')
  return data as T
}
export const post=<T>(path:string,data:unknown)=>api<T>(path,{method:'POST',body:JSON.stringify(data)})
export type StoreOrder={id:string,status:number,paid:boolean,total:number,created_at:string,customer?:{name:string,email:string,phone:string},items?:unknown,shipment?:{courier:string,tracking:string},history?:{status:number;at:string}[]}
export const dateLabel=(date:string)=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(date))

export async function hydrateCatalogue() {
  if(pagesPreview)return
  try {
    const result=await api<{products:typeof products;rules:typeof defaultRules;whatsapp?:string}>('/catalogue',{signal:AbortSignal.timeout(2200)})
    products.splice(0,products.length,...result.products)
    Object.assign(defaultRules,result.rules)
    configureWhatsApp(result.whatsapp)
  } catch {
    // The published sample catalogue also supports stand-alone storefront previews.
  }
}
