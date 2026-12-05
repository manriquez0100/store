const wholePesos = new Intl.NumberFormat('es-MX', {style:'currency',currency:'MXN',minimumFractionDigits:0,maximumFractionDigits:0});
const exactPesos = new Intl.NumberFormat('es-MX', {style:'currency',currency:'MXN',minimumFractionDigits:2,maximumFractionDigits:2});
// New catalog prices are whole pesos. Preserve exact historical paid orders.
export function formatMoney(value:number){return (Number.isInteger(value)?wholePesos:exactPesos).format(value);}
