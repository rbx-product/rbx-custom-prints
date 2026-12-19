import {areas} from './pricing.js'
export function printBox(area, side, productId='classic-tee') {
  const spec=areas[area]
  const scale=5.8
  const width=spec.width*scale
  const height=spec.height*scale
  const center=area==='chest' && side==='front'?314:260
  const y=area==='chest'?126:productId==='pique-polo' && side==='front'?151:109
  return {x:center-width/2,y,width,height}
}
export function clampLayer(layer, box, snap=false) {
  const radians=layer.rotation*Math.PI/180
  const cos=Math.abs(Math.cos(radians))
  const sin=Math.abs(Math.sin(radians))
  const fullWidth=layer.width*cos+layer.height*sin
  const fullHeight=layer.width*sin+layer.height*cos
  const scale=Math.min(1,box.width/fullWidth,box.height/fullHeight)
  const halfWidth=fullWidth*scale/2
  const halfHeight=fullHeight*scale/2
  const centerX=box.x+box.width/2
  const centerY=box.y+box.height/2
  const x=snap && Math.abs(layer.x-centerX)<5 ? centerX : layer.x
  const y=snap && Math.abs(layer.y-centerY)<5 ? centerY : layer.y
  return {...layer,width:layer.width*scale,height:layer.height*scale,
    x:Math.max(box.x+halfWidth,Math.min(x,box.x+box.width-halfWidth)),
    y:Math.max(box.y+halfHeight,Math.min(y,box.y+box.height-halfHeight)),
    fontSize:layer.fontSize ? layer.fontSize*scale : undefined}
}
