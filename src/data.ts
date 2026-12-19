import seed from '../shared/catalogue.json'
import { colours, areas } from '../shared/pricing.js'

export const pagesPreview=import.meta.env.MODE==='pages'
export const siteAsset=(path:string)=>import.meta.env.BASE_URL+path

export type Product = typeof seed[number]
export type Colour = keyof typeof colours
export type Area = keyof typeof areas
export type Side = 'front' | 'back'
export type Layer = {
  id: string
  kind: 'text' | 'image'
  x: number
  y: number
  width: number
  height: number
  rotation: number
  text?: string
  font?: string
  fontSize?: number
  fill?: string
  bold?: boolean
  italic?: boolean
  align?: 'left' | 'center' | 'right'
  src?: string
  original?: string
  fileName?: string
  pixels?: number
}
export type Design = {
  id: string
  productId: string
  colour: Colour
  size: string
  quantity: number
  notes: string
  areas: Record<Side, Area>
  layers: Record<Side, Layer[]>
}
export const products: Product[] = [...seed]
export const productFor = (id?: string | null) => products.find(product => product.id === id) ?? seed.find(product => product.id === id) ?? products[0] ?? seed[0]
export const hasPrint = (design: Design, side: Side) => design.layers[side].some(layer => layer.kind === 'image' || layer.text?.trim())
export const lineFor = (design: Design) => ({
  productId:design.productId, colour:design.colour, size:design.size, quantity:design.quantity,
  front:hasPrint(design,'front') ? design.areas.front : null,
  back:hasPrint(design,'back') ? design.areas.back : null
})
export function makeDesign(product: Product): Design {
  return {id:crypto.randomUUID(), productId:product.id, colour:product.colours[0] as Colour, size:product.sizes[1], quantity:1,
    notes:'', areas:{front:'a4',back:'a4'}, layers:{front:[],back:[]}}
}
export const statuses = ['Order placed','Payment confirmed','Design under review','Design approved','Printing in progress','Quality inspection','Packed','Shipped','Delivered','Cancelled or refunded']

export function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('rbx-workspace',1)
    request.onupgradeneeded = () => request.result.createObjectStore('data')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}
export async function readStore<T>(key: string): Promise<T | undefined> {
  const db = await openStore()
  return new Promise((resolve,reject) => {
    const transaction = db.transaction('data')
    const request = transaction.objectStore('data').get(key)
    request.onsuccess = () => resolve(request.result)
    transaction.oncomplete = () => db.close()
    transaction.onerror = () => {db.close(); reject(transaction.error)}
  })
}
export async function writeStore<T>(key: string, value:T) {
  const db = await openStore()
  return new Promise<void>((resolve,reject) => {
    const transaction = db.transaction('data','readwrite')
    transaction.objectStore('data').put(value,key)
    transaction.oncomplete = () => {db.close();resolve()}
    transaction.onabort = () => {db.close();reject(transaction.error)}
  })
}
let whatsapp = pagesPreview?'':String(import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g,'')
export function configureWhatsApp(number?:string) {
  if(!whatsapp && number && /^\d{8,15}$/.test(number))whatsapp=number
}
export const contactEmail = pagesPreview?'':String(import.meta.env.VITE_CONTACT_EMAIL ?? '')
export function whatsAppUrl(message: string) {
  return whatsapp ? 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(message) : null
}
export function download(data: string | Blob, fileName:string) {
  const href = typeof data === 'string' ? data : URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = href
  link.download = fileName
  link.click()
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(href),1000)
}
