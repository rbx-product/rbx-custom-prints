export const colours = {
  ink: { name: 'Jet Black', hex: '#272729' },
  cream: { name: 'Bone', hex: '#e7ddc7' },
  navy: { name: 'Slate Navy', hex: '#344456' },
  white: { name: 'White', hex: '#f4f2ed' },
  rust: { name: 'Terracotta', hex: '#a85747' }
}
export const areas = {
  chest: { name: 'Small chest', width: 10, height: 10, price: 50, backPrice: 100 },
  a4: { name: 'Standard A4', width: 21, height: 29.7, price: 150, backPrice: 125 },
  a3: { name: 'Large A3', width: 29.7, height: 42, price: 200, backPrice: 150 }
}
export const defaultRules = {shipping: 69, freeShipping: 1499, taxBps: 0, bulkAt: 25, bulkBps: 1000, nameNumber: 60, print: areas}
export function linePrice(product, item, rules = defaultRules) {
  if (!product || !product.colours.includes(item.colour) || !product.sizes.includes(item.size) ||
    !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > product.stock ||
    (item.front && !product.areas.includes(item.front)) ||
    (item.back && (!product.back || !product.areas.includes(item.back)))) throw new Error('This garment configuration is unavailable.')
  const print = (item.front ? rules.print[item.front].price : 0) + (item.back ? rules.print[item.back].backPrice : 0) + (item.nameNumber ? rules.nameNumber : 0)
  const gross = Math.round((product.price + print) * 100) * item.quantity
  const discount = item.quantity >= rules.bulkAt ? Math.round(gross * rules.bulkBps / 10000) : 0
  return { garment: product.price, print, discount, total: gross - discount }
}
export function quoteOrder(products, items, rules = defaultRules) {
  const lines = items.map(item => linePrice(products.find(product => product.id === item.productId), item, rules))
  const subtotal = lines.reduce((sum, line) => sum + line.total, 0)
  const shipping = subtotal && subtotal < rules.freeShipping * 100 ? rules.shipping * 100 : 0
  const tax = Math.round((subtotal + shipping) * rules.taxBps / 10000)
  return {lines, subtotal, shipping, tax, total: subtotal + shipping + tax}
}
export const money = (rupees) => new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:2, minimumFractionDigits:0}).format(rupees)
export const effectiveDpi = (pixels, rendered, viewWidth, centimetres) => Math.round(pixels / (rendered / viewWidth * centimetres / 2.54))
