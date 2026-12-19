import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {useNavigate,useSearchParams,Link} from 'react-router-dom'
import {ArrowDown,ArrowRight,ArrowUp,Copy,Download,ImagePlus,Redo2,RotateCcw,Save,ShoppingBag,Trash2,Type,Undo2} from 'lucide-react'
import {Stage,Layer as CanvasLayer,Image as CanvasImage,Text,Rect,Line,Group,Transformer} from 'react-konva'
import type Konva from 'konva'
import {areas,colours,effectiveDpi,linePrice,money} from '../shared/pricing.js'
import {printBox,clampLayer} from '../shared/geometry.js'
import {download,hasPrint,lineFor,makeDesign,productFor,products,type Area,type Colour,type Design,type Layer,type Side} from './data'
import {useShop} from './store'
import {Button} from './button'
import {PageTitle} from './storefront'
import {fonts,loadImage,mockRect,placement,readArtwork,renderArtwork,stageHeight,stageWidth,textProps,tintedShirt} from './artwork'

function ArtworkImage({item}:{item:Layer}) {
  const [img,setImg]=useState<HTMLImageElement>()
  useEffect(()=>{
    let active=true
    setImg(undefined)
    if(item.src) loadImage(item.src).then(value=>{if(active)setImg(value)}).catch(()=>{})
    return ()=>{active=false}
  },[item.src])
  return <CanvasImage image={img} width={item.width} height={item.height}/>
}
export default function Studio() {
  const [params]=useSearchParams()
  const shop=useShop()
  const draft=shop.drafts.find(item=>item.id===params.get('draft')) ?? shop.cart.find(item=>item.id===params.get('item'))
  if(!shop.ready) return <section className="section shell">Opening the design studio…</section>
  const requested=draft?.productId ?? params.get('product')
  const product=requested?products.find(p=>p.id===requested && p.stock>0):products.find(p=>p.stock>0)
  if(!product) return <section className="section shell"><PageTitle label="DESIGN STUDIO" title="Garment unavailable">Choose an in-stock garment to start a design.</PageTitle><Button asChild><Link to="/shop">Browse garments <ArrowRight size={16}/></Link></Button></section>
  return <Editor key={params.toString()} initial={draft?{...draft,quantity:Math.min(product.stock,draft.quantity)}:makeDesign(product)} inCart={Boolean(params.get('item') && draft)}/>
}
function Editor({initial,inCart}:{initial:Design,inCart:boolean}) {
  const shop=useShop()
  const navigate=useNavigate()
  const [history,setHistory]=useState({past:[] as Design[],now:initial,next:[] as Design[]})
  const [side,setSide]=useState<Side>('front')
  const [selected,setSelected]=useState<string>()
  const [mock,setMock]=useState<HTMLCanvasElement>()
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [guides,showGuides]=useState(false)
  const [canvasWidth,setCanvasWidth]=useState(stageWidth)
  const viewport=useRef<HTMLDivElement>(null)
  const transformer=useRef<Konva.Transformer>(null)
  const group=useRef<Konva.Group>(null)
  const uploader=useRef<HTMLInputElement>(null)
  const design=history.now
  const product=productFor(design.productId)
  const layers=design.layers[side]
  const active=layers.find(layer=>layer.id===selected)
  const area=areas[design.areas[side]]
  const box=printBox(design.areas[side],side,design.productId)
  const print=linePrice(product,lineFor(design))
  const scale=canvasWidth/stageWidth
  useEffect(()=>{
    let cancelled=false
    tintedShirt(side,design.colour,design.productId).then(shirt=>{if(!cancelled)setMock(shirt)}).catch(()=>{if(!cancelled)setMock(undefined)})
    return ()=>{cancelled=true}
  },[side,design.colour,design.productId])
  useEffect(()=>{
    if(!viewport.current) return
    const observer=new ResizeObserver(([entry])=>setCanvasWidth(Math.min(600,entry.contentRect.width)))
    observer.observe(viewport.current)
    return ()=>observer.disconnect()
  },[])
  useLayoutEffect(()=>{
    const anchor=transformer.current
    const chosen=group.current?.getChildren().find(node=>node.id()===selected)
    anchor?.nodes(chosen?[chosen]:[])
    anchor?.getLayer()?.batchDraw()
  },[selected,layers,side,canvasWidth])

  function commit(apply:(value:Design)=>Design) {
    setHistory(value=>({past:[...value.past.slice(-29),value.now],now:apply(value.now),next:[]}))
  }
  function undo() {
    setHistory(value=>value.past.length?{past:value.past.slice(0,-1),now:value.past.at(-1)!,next:[value.now,...value.next]}:value)
  }
  function redo() {
    setHistory(value=>value.next.length?{past:[...value.past,value.now],now:value.next[0],next:value.next.slice(1)}:value)
  }
  function setLayers(apply:(layers:Layer[])=>Layer[]) {
    commit(value=>({...value,layers:{...value.layers,[side]:apply(value.layers[side])}}))
  }
  function updateLayer(id:string,props:Partial<Layer>) {
    setLayers(items=>items.map(item=>item.id===id?clampLayer({...item,...props},box):item))
  }
  function switchSide(value:Side) {
    setSide(value)
    setSelected(undefined)
    setMessage('')
  }
  function changeProduct(id:string) {
    const next=productFor(id)
    commit(value=>{
      const nextAreas={...value.areas}
      const nextLayers={...value.layers}
      for(const face of ['front','back'] as const) {
        if(!next.areas.includes(nextAreas[face])) nextAreas[face]='a4'
        nextLayers[face]=nextLayers[face].map(item=>clampLayer(item,printBox(nextAreas[face],face,id)))
      }
      return {...value,productId:id,colour:next.colours.includes(value.colour)?value.colour:next.colours[0] as Colour,
        size:next.sizes.includes(value.size)?value.size:next.sizes[0],quantity:Math.min(next.stock,value.quantity),areas:nextAreas,layers:nextLayers}
    })
  }
  function chooseArea(value:Area) {
    commit(current=>({...current,areas:{...current.areas,[side]:value},layers:{...current.layers,
      [side]:current.layers[side].map(item=>clampLayer(item,printBox(value,side,current.productId)))}}))
  }
  function addLayer(layer:Omit<Layer,'id'|'x'|'y'|'rotation'>) {
    const item=clampLayer({...layer,id:crypto.randomUUID(),x:box.x+box.width/2,y:box.y+box.height/2,rotation:0},box)
    setLayers(items=>[...items,item])
    setSelected(item.id)
  }
  function addText() {
    addLayer({kind:'text',width:box.width*.9,height:Math.min(box.height,86),text:'YOUR DESIGN',font:'Barlow Condensed',
      fontSize:Math.min(27,box.width/6),fill:['cream','white'].includes(design.colour)?'#171717':'#ffffff',bold:true,align:'center'})
  }
  async function upload(file:File) {
    setBusy(true)
    setMessage('')
    try {
      const artwork=await readArtwork(file)
      const width=Math.min(box.width*.77,box.height*.77*artwork.ratio)
      addLayer({...artwork,kind:'image',width,height:width/artwork.ratio})
    } catch(error) {setMessage((error as Error).message)}
    finally {setBusy(false)}
  }
  function removeLayer() {
    setLayers(items=>items.filter(item=>item.id!==selected))
    setSelected(undefined)
  }
  function duplicate() {
    if(!active)return
    const item=clampLayer({...active,id:crypto.randomUUID(),x:active.x+10,y:active.y+10},box)
    setLayers(items=>[...items,item])
    setSelected(item.id)
  }
  function reorder(offset:number) {
    setLayers(items=>{
      const index=items.findIndex(item=>item.id===selected)
      if(index<0 || index+offset<0 || index+offset>=items.length)return items
      const copy=[...items]
      const [item]=copy.splice(index,1)
      copy.splice(index+offset,0,item)
      return copy
    })
  }
  async function run(task:()=>Promise<unknown>) {
    setMessage('')
    setBusy(true)
    try {await task()} catch(error) {setMessage((error as Error).message)}
    finally {setBusy(false)}
  }
  async function exportDesign() {
    const previews=await Promise.all((['front','back'] as const).map(face=>renderArtwork(design,face,true)))
    const files=await Promise.all((['front','back'] as const).map(face=>hasPrint(design,face)?renderArtwork(design,face):null))
    const dimensions=Object.fromEntries((['front','back'] as const).filter(face=>hasPrint(design,face)).map(face=>[face,{widthCm:areas[design.areas[face]].width,heightCm:areas[design.areas[face]].height,dpi:300}]))
    download(new Blob([JSON.stringify({design,dimensions,previews:{front:previews[0],back:previews[1]},artwork:{front:files[0],back:files[1]}},null,2)],{type:'application/json'}),'rbx-'+design.id+'.json')
    shop.notify('Design package downloaded.')
  }
  const lowRes=layers.flatMap(item=>item.kind==='image' && item.pixels?[{name:item.fileName,dpi:effectiveDpi(item.pixels,item.width,box.width,area.width)}]:[]).filter(item=>item.dpi<150)
  const layerIndex=layers.findIndex(layer=>layer.id===selected)

  return <section className="shell section studio-section"><div className="editor-head">
    <PageTitle label="MAKE IT YOURS" title="Design studio">Customise a garment and preview your print.</PageTitle>
    <div className="form-actions"><Button variant="outline" asChild><Link to="/designs">Saved designs</Link></Button><Button variant="outline" disabled={busy} onClick={()=>run(()=>shop.save(design))}><Save size={15}/> Save</Button></div>
  </div>
  <div className="editor-layout">
    <div className="canvas-panel">
      <div className="canvas-tools">
        <div className="segments">{(['front','back'] as const).map(face=><button key={face} aria-pressed={side===face} disabled={busy} onClick={()=>switchSide(face)}>{face==='front'?'Front':'Back'}{hasPrint(design,face)&&<i/>}</button>)}</div>
        <div className="mini-tools"><button className="icon-button" title="Undo" aria-label="Undo" disabled={!history.past.length || busy} onClick={undo}><Undo2 size={17}/></button><button className="icon-button" title="Redo" aria-label="Redo" disabled={!history.next.length || busy} onClick={redo}><Redo2 size={17}/></button>
        <button className="icon-button" title="Clear this side" aria-label="Clear this side" disabled={!layers.length || busy} onClick={()=>{if(window.confirm('Clear all artwork on this side?')){setLayers(()=>[]);setSelected(undefined)}}}><RotateCcw size={16}/></button></div>
      </div>
      <div className="editor-viewport" ref={viewport} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files[0]&&!busy) void upload(e.dataTransfer.files[0])}}>
        <Stage width={canvasWidth} height={stageHeight*scale} scaleX={scale} scaleY={scale} onPointerDown={e=>{if(e.target===e.target.getStage())setSelected(undefined)}}>
          <CanvasLayer>
            {mock&&<CanvasImage {...mockRect} image={mock} listening={false}/>}
            <Rect {...box} stroke="#f38c65" strokeWidth={1.2} dash={[5,4]} listening={false}/>
            {guides&&<><Line points={[box.x+box.width/2,box.y,box.x+box.width/2,box.y+box.height]} stroke="#ff925f" dash={[3,4]} listening={false}/><Line points={[box.x,box.y+box.height/2,box.x+box.width,box.y+box.height/2]} stroke="#ff925f" dash={[3,4]} listening={false}/></>}
            {!layers.length&&<Text {...box} text="PRINT AREA" fontSize={10} align="center" verticalAlign="middle" fill="#f5a687" listening={false}/>}
            <Group ref={group} clipX={box.x} clipY={box.y} clipWidth={box.width} clipHeight={box.height}>
              {layers.map(item=><Group key={item.id} {...placement(item)} draggable={!busy} onPointerDown={()=>setSelected(item.id)}
                onDragStart={()=>showGuides(true)} onDragMove={e=>{const node=e.currentTarget;const next=clampLayer({...item,x:node.x(),y:node.y()},box,true);node.position({x:next.x,y:next.y})}}
                onDragEnd={e=>{showGuides(false);updateLayer(item.id,{x:e.currentTarget.x(),y:e.currentTarget.y()})}}
                onTransformEnd={e=>{const node=e.currentTarget;const factor=Math.max(.15,node.scaleX());node.scale({x:1,y:1});updateLayer(item.id,{x:node.x(),y:node.y(),rotation:node.rotation(),width:item.width*factor,height:item.height*factor,fontSize:item.fontSize?item.fontSize*factor:undefined})}}>
                <Rect width={item.width} height={item.height} fill="rgba(0,0,0,0.001)"/>
                {item.kind==='text'?<Text width={item.width} height={item.height} {...textProps(item)}/>:<ArtworkImage item={item}/>}
              </Group>)}
            </Group>
            <Transformer ref={transformer} flipEnabled={false} keepRatio enabledAnchors={['top-left','top-right','bottom-left','bottom-right']} anchorSize={8} rotateAnchorOffset={21} borderStroke="#ff6a37" anchorStroke="#ff6a37" boundBoxFunc={(old,next)=>next.width<9||next.height<9?old:next}/>
          </CanvasLayer>
        </Stage>
      </div>
      <div className="canvas-footer"><span><i/> {area.name} · {area.width} × {area.height} cm</span><span>{side==='front'?'Front':'Back'} view</span></div>
      <div className="editor-actions"><Button variant="outline" disabled={busy} onClick={()=>uploader.current?.click()}><ImagePlus size={16}/> Upload artwork</Button><Button variant="outline" disabled={busy} onClick={addText}><Type size={16}/> Add text</Button>
      <input ref={uploader} type="file" hidden accept=".png,.jpg,.jpeg,.svg,.webp" onChange={e=>{const file=e.currentTarget.files?.[0];if(file)void upload(file);e.currentTarget.value=''}}/></div>
      {lowRes.length>0&&<div className="editor-warning" role="status">{lowRes.map(({name,dpi},i)=><p key={i}>{name} is about {dpi} DPI at this size. Use a higher-resolution image or scale it down.</p>)}</div>}
    </div>
    <div className="stack editor-sidebar">
      <section className="panel">
        <h2>Garment settings</h2>
        <div className="form-grid">
          <label className="field-wide">Garment<select disabled={busy} value={product.id} onChange={e=>changeProduct(e.target.value)}>{products.map(p=><option key={p.id} value={p.id} disabled={!p.stock}>{p.name} · {money(p.price)}</option>)}</select></label>
          <div className="field field-wide">Colour · {colours[design.colour].name}<div className="colour-picks">{product.colours.map(c=><button key={c} aria-label={colours[c as Colour].name} aria-pressed={c===design.colour} style={{background:colours[c as Colour].hex}} disabled={busy} onClick={()=>commit(value=>({...value,colour:c as Colour}))}/>)}</div></div>
          <label>Size<select value={design.size} disabled={busy} onChange={e=>commit(value=>({...value,size:e.target.value}))}>{product.sizes.map(size=><option key={size}>{size}</option>)}</select></label>
          <label>Quantity<input type="number" min={1} max={product.stock} disabled={busy} value={design.quantity} onChange={e=>{const quantity=Math.max(1,Math.min(product.stock,Math.floor(e.target.valueAsNumber||1)));commit(value=>({...value,quantity}))}}/></label>
          <label className="field-wide">Print area<select value={design.areas[side]} disabled={busy} onChange={e=>chooseArea(e.target.value as Area)}>{product.areas.map(key=><option key={key} value={key}>{areas[key as Area].name} · {money(side==='front'?areas[key as Area].price:areas[key as Area].backPrice)}</option>)}</select></label>
        </div>
      </section>
      {layers.length>0&&<section className="panel">
        <h2>{side==='front'?'Front':'Back'} layers</h2>
        <div className="layer-list">{[...layers].reverse().map(layer=><button key={layer.id} onClick={()=>setSelected(layer.id)} aria-pressed={layer.id===selected}>{layer.kind==='text'?<Type size={15}/>:<ImagePlus size={15}/>}<span>{layer.text || layer.fileName || 'Text'}</span></button>)}</div>
        {active&&<><div className="mini-tools layer-tools">
          <button className="icon-button" title="Move forward" aria-label="Move forward" disabled={layerIndex===layers.length-1} onClick={()=>reorder(1)}><ArrowUp size={16}/></button>
          <button className="icon-button" title="Move backward" aria-label="Move backward" disabled={layerIndex===0} onClick={()=>reorder(-1)}><ArrowDown size={16}/></button>
          <button className="icon-button" title="Duplicate layer" aria-label="Duplicate layer" onClick={duplicate}><Copy size={16}/></button>
          <button className="icon-button" title="Delete layer" aria-label="Delete layer" onClick={removeLayer}><Trash2 size={16}/></button>
        </div>
        <div className="form-grid">
          {active.kind==='text'&&<>
            <label className="field-wide">Text<textarea rows={2} value={active.text} maxLength={180} onChange={e=>updateLayer(active.id,{text:e.target.value})}/></label>
            <label>Font<select value={active.font} onChange={e=>updateLayer(active.id,{font:e.target.value})}>{fonts.map(font=><option key={font}>{font}</option>)}</select></label>
            <label>Text colour<input type="color" value={active.fill} onChange={e=>updateLayer(active.id,{fill:e.target.value})}/></label>
            <label>Font size<input type="number" min={5} max={100} value={Math.round(active.fontSize ?? 20)} onChange={e=>updateLayer(active.id,{fontSize:Math.max(5,Math.min(100,e.target.valueAsNumber||5))})}/></label>
            <label>Alignment<select value={active.align} onChange={e=>updateLayer(active.id,{align:e.target.value as Layer['align']})}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
            <label className="checkbox-row"><input type="checkbox" checked={active.bold} onChange={e=>updateLayer(active.id,{bold:e.target.checked})}/> Bold</label>
            <label className="checkbox-row"><input type="checkbox" checked={active.italic} onChange={e=>updateLayer(active.id,{italic:e.target.checked})}/> Italic</label>
          </>}
          <label>Horizontal position<input type="range" min={box.x} max={box.x+box.width} step={1} value={active.x} onChange={e=>updateLayer(active.id,{x:e.target.valueAsNumber})}/></label>
          <label>Vertical position<input type="range" min={box.y} max={box.y+box.height} step={1} value={active.y} onChange={e=>updateLayer(active.id,{y:e.target.valueAsNumber})}/></label>
          <label>Width<input type="range" min={8} max={box.width} step={1} value={active.width} onChange={e=>{const width=e.target.valueAsNumber;updateLayer(active.id,{width,height:active.height*width/active.width,fontSize:active.fontSize?active.fontSize*width/active.width:undefined})}}/></label>
          <label>Rotation<input type="range" min={-180} max={180} step={1} value={active.rotation} onChange={e=>updateLayer(active.id,{rotation:e.target.valueAsNumber})}/></label>
        </div></>}
      </section>}
      <section className="panel price-panel">
        <h2>Price estimate</h2>
        <dl><dt>Base garment</dt><dd>{money(print.garment)}</dd><dt>Printing per garment</dt><dd>{money(print.print)}</dd><dt>Quantity</dt><dd>{design.quantity}</dd>{print.discount>0&&<><dt>Bulk discount</dt><dd>−{money(print.discount/100)}</dd></>}<dt className="total">Subtotal</dt><dd className="total">{money(print.total/100)}</dd></dl>
        <label className="field">Production notes<textarea rows={2} value={design.notes} maxLength={500} onChange={e=>{const notes=e.target.value;commit(value=>({...value,notes}))}}/></label>
        <Button disabled={busy} onClick={()=>run(async()=>{await shop.changeCart(items=>inCart?items.map(item=>item.id===design.id?design:item):[...items,{...design,id:crypto.randomUUID()}]);navigate('/cart')})}><ShoppingBag size={16}/>{inCart?'Update bag':'Add to bag'}<ArrowRight size={16}/></Button>
        <Button variant="outline" disabled={busy} onClick={()=>run(exportDesign)}><Download size={16}/> Download design package</Button>
        {(['front','back'] as const).filter(face=>hasPrint(design,face)).map(face=><Button key={face} variant="ghost" disabled={busy} onClick={()=>run(async()=>download(await renderArtwork(design,face),'rbx-'+face+'-300dpi.png'))}><Download size={14}/> {face==='front'?'Front':'Back'} print PNG</Button>)}
        {message&&<p role="alert" className="error">{message}</p>}
      </section>
    </div>
  </div></section>
}
