import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import {readStore,writeStore,type Design} from './data'

const Shop = createContext<{
  cart:Design[], drafts:Design[], ready:boolean, notice:string,
  save:(design:Design)=>Promise<void>, removeDraft:(id:string)=>Promise<void>,
  changeCart:(update:(items:Design[])=>Design[])=>Promise<void>, notify:(message:string)=>void
} | null>(null)

export function ShopProvider({children}:{children:ReactNode}) {
  const [cart,setCart] = useState<Design[]>([])
  const [drafts,setDrafts] = useState<Design[]>([])
  const [ready,setReady] = useState(false)
  const [notice,notify] = useState('')
  const cartRef = useRef<Design[]>([])
  const draftRef = useRef<Design[]>([])
  useEffect(() => {
    Promise.all([readStore<Design[]>('cart'),readStore<Design[]>('drafts')])
      .then(([items,saved]) => {setCart(cartRef.current=items ?? []);setDrafts(draftRef.current=saved ?? [])})
      .catch(() => notify('Browser storage is unavailable.')).finally(()=>setReady(true))
  },[])
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(()=>notify(''),4500)
    return () => clearTimeout(timeout)
  },[notice])
  async function changeCart(update:(items:Design[])=>Design[]) {
    const next = update(cartRef.current)
    cartRef.current=next
    setCart(next)
    await writeStore('cart',next)
  }
  async function save(design:Design) {
    const next=[design,...draftRef.current.filter(item=>item.id!==design.id)]
    await writeStore('drafts',next)
    setDrafts(draftRef.current=next)
    notify('Design saved on this device.')
  }
  async function removeDraft(id:string) {
    const next=draftRef.current.filter(item=>item.id!==id)
    await writeStore('drafts',next)
    setDrafts(draftRef.current=next)
  }
  return <Shop.Provider value={{cart,drafts,ready,notice,save,removeDraft,changeCart,notify}}>{children}</Shop.Provider>
}
export function useShop() {
  const shop = useContext(Shop)
  if (!shop) throw new Error('Missing shop provider')
  return shop
}
