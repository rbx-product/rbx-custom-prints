import {createHash,createHmac,timingSafeEqual} from 'node:crypto'

export const hmac=(content,secret)=>createHmac('sha256',secret).update(content).digest('hex')
export const hash=value=>createHash('sha256').update(value).digest('hex')
export function equalHex(expected,heard) {
  if(typeof heard!=='string'||heard.length!==expected.length||!/^[\da-f]+$/i.test(heard))return false
  return timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(heard,'hex'))
}
export function verifiesCheckout(orderId,paymentId,signature,secret) {
  return equalHex(hmac(orderId+'|'+paymentId,secret),signature)
}
export function matchesCaptured(payment,order) {
  return payment.status==='captured' && payment.order_id===order.provider_order &&
    payment.amount===order.total && payment.currency==='INR'
}
