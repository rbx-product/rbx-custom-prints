import Konva from 'konva'
import DOMPurify from 'dompurify'
import {areas,colours} from '../shared/pricing.js'
import {printBox} from '../shared/geometry.js'
import {siteAsset,type Design,type Layer,type Side} from './data'

export const stageWidth=520
export const stageHeight=416
export const mockRect={x:66,y:17,width:388,height:380}
export const shirtSrc=(side:Side)=>siteAsset('images/mock-'+side+'.webp')
export const fonts=['Inter','Barlow Condensed','Noto Sans Tamil','Georgia','Courier New']

export function textProps(layer:Layer) {
  return {text:layer.text ?? '',fontFamily:layer.font ?? 'Inter',fontSize:layer.fontSize ?? 22,
    fill:layer.fill ?? '#ffffff',fontStyle:[layer.italic?'italic':'',layer.bold?'bold':''].filter(Boolean).join(' ') || 'normal',
    align:layer.align ?? 'center',verticalAlign:'middle' as const,lineHeight:1.1,wrap:'word' as const,ellipsis:false}
}
export function placement(layer:Layer) {
  return {id:layer.id,x:layer.x,y:layer.y,width:layer.width,height:layer.height,
    offsetX:layer.width/2,offsetY:layer.height/2,rotation:layer.rotation}
}
export function loadImage(src:string):Promise<HTMLImageElement> {
  return new Promise((resolve,reject)=>{
    const image=new window.Image()
    image.onload=()=>resolve(image)
    image.onerror=()=>reject(new Error('This image could not be decoded.'))
    image.src=src
  })
}
function dataUrlBytes(source:string) {
  return Uint8Array.from(atob(source.slice(source.indexOf(',')+1)),char=>char.charCodeAt(0))
}
export function artworkBlob(source:string) {
  const mime=source.slice(5,source.indexOf(';'))
  return new Blob([dataUrlBytes(source)],{type:mime})
}
function withPrintDensity(source:string,dpi:number) {
  const png=dataUrlBytes(source)
  const chunk=new Uint8Array(21)
  const view=new DataView(chunk.buffer)
  const pixelsPerMetre=Math.round(dpi/.0254)
  view.setUint32(0,9)
  chunk.set([112,72,89,115],4)
  view.setUint32(8,pixelsPerMetre)
  view.setUint32(12,pixelsPerMetre)
  chunk[16]=1
  let crc=0xffffffff
  for(const byte of chunk.subarray(4,17)) {
    crc^=byte
    for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  view.setUint32(17,(crc^0xffffffff)>>>0)
  const endOfHeader=33
  const print=new Blob([png.subarray(0,endOfHeader),chunk,png.subarray(endOfHeader)],{type:'image/png'})
  return readDataUrl(print)
}
export async function tintedShirt(side:Side, colour:Design['colour'], productId:string) {
  const item=productId==='pique-polo'?'polo':productId==='sport-jersey'?'jersey':productId==='oversized-tee'?'oversized':''
  const src = item ? siteAsset('images/mock-'+item+'-'+side+'.webp') : shirtSrc(side)
  const shirt=await loadImage(src).catch(()=>loadImage(shirtSrc(side)))
  const canvas=document.createElement('canvas')
  canvas.width=shirt.width
  canvas.height=shirt.height
  const context=canvas.getContext('2d')!
  context.drawImage(shirt,0,0)
  const pixels=context.getImageData(0,0,canvas.width,canvas.height)
  const hue=colours[colour].hex.slice(1).match(/../g)!.map(v=>parseInt(v,16))
  for (let i=0;i<pixels.data.length;i+=4) {
    const luminance=(pixels.data[i]*.22+pixels.data[i+1]*.7+pixels.data[i+2]*.08)/210
    for(let c=0;c<3;c++) pixels.data[i+c]=Math.round(hue[c]*luminance + Math.max(0,luminance-.9)*55)
  }
  context.putImageData(pixels,0,0)
  return canvas
}
const readDataUrl=(file:Blob)=>new Promise<string>((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(String(reader.result))
  reader.onerror=()=>reject(reader.error)
  reader.readAsDataURL(file)
})
export async function readArtwork(file:File) {
  if (file.size>8*1024*1024) throw new Error('Choose a file under 8 MB.')
  const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer())
  const signature=Array.from(bytes).map(x=>x.toString(16).padStart(2,'0')).join('')
  const isSvg=/\.svg$/i.test(file.name)
  const mime=signature.startsWith('89504e470d0a1a0a')?'image/png':signature.startsWith('ffd8ff')?'image/jpeg':
    signature.startsWith('52494646') && signature.slice(16,24)==='57454250'?'image/webp':null
  if (!isSvg && !mime) throw new Error('Choose a valid PNG, JPEG, SVG or WebP file.')
  const original=await readDataUrl(file)
  let source=original
  if (isSvg) {
    const sanitized=DOMPurify.sanitize(await file.text(),{USE_PROFILES:{svg:true,svgFilters:false},FORBID_TAGS:['style','image','use','foreignObject'],FORBID_ATTR:['style','href','xlink:href']})
    const svg=new DOMParser().parseFromString(sanitized,'image/svg+xml').documentElement
    if(svg.localName!=='svg') throw new Error('This SVG is invalid.')
    const viewBox=svg.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number)
    const width=viewBox?.[2] || Number.parseFloat(svg.getAttribute('width') ?? '')
    const height=viewBox?.[3] || Number.parseFloat(svg.getAttribute('height') ?? '')
    if (!(width>0 && height>0 && Number.isFinite(width+height))) throw new Error('The SVG needs valid dimensions.')
    if(!viewBox) svg.setAttribute('viewBox','0 0 '+width+' '+height)
    const scale=3600/Math.max(width,height)
    svg.setAttribute('width',String(Math.max(1,Math.round(width*scale))))
    svg.setAttribute('height',String(Math.max(1,Math.round(height*scale))))
    source='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
  }
  const image=await loadImage(source)
  const width=image.naturalWidth
  const height=image.naturalHeight
  if (!width || !height || width*height>40000000) throw new Error('Choose an image under 40 megapixels.')
  if (isSvg) {
    const canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=height
    canvas.getContext('2d')!.drawImage(image,0,0)
    source=canvas.toDataURL()
  }
  return {src:source,original,fileName:file.name,pixels:width,ratio:width/height}
}
export async function renderArtwork(design:Design,side:Side,preview=false) {
  const container=document.createElement('div')
  const stage=new Konva.Stage({container,width:stageWidth,height:stageHeight})
  try {
    const canvas=new Konva.Layer()
    stage.add(canvas)
    const bound=printBox(design.areas[side],side,design.productId)
    if(preview) canvas.add(new Konva.Image({...mockRect,image:await tintedShirt(side,design.colour,design.productId)}))
    const group=new Konva.Group({clipX:bound.x,clipY:bound.y,clipWidth:bound.width,clipHeight:bound.height})
    canvas.add(group)
    for(const item of design.layers[side]) {
      if(item.kind==='text') {
        const style=(item.italic?'italic ':'')+(item.bold?'700':'400')
        await document.fonts.load(style+' '+Math.ceil(item.fontSize ?? 22)+'px "'+(item.font ?? 'Inter')+'"',item.text ?? '')
        group.add(new Konva.Text({...placement(item),...textProps(item)}))
      } else if(item.src) group.add(new Konva.Image({...placement(item),image:await loadImage(item.src)}))
    }
    if(preview) return stage.toDataURL({pixelRatio:1.25})
    return withPrintDensity(stage.toDataURL({...bound,pixelRatio:300*areas[design.areas[side]].width/2.54/bound.width}),300)
  } finally {stage.destroy()}
}
