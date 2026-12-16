// Keep missing values at the bottom in either direction, and use the original
// row order to break ties. Compare raw numbers rather than rounded labels.
export function compareNumbers(a,b,direction='desc') {
  const x=Number.isFinite(a),y=Number.isFinite(b);
  if(!x||!y)return x?-1:y?1:0;
  return direction==='asc'?a-b:b-a;
}
export function sortNumericRows(rows,value,direction) {
  return rows.map((row,index)=>({row,index,value:value(row)}))
    .sort((a,b)=>compareNumbers(a.value,b.value,direction)||a.index-b.index)
    .map(x=>x.row);
}
export function winRate(wins,losses,ties=0) {
  const games=wins+losses+ties;
  return games>0?(wins+ties/2)/games:null;
}
export function sideExtreme(sides,metric,direction='desc') {
  const scores=sides.map(metric).filter(Number.isFinite);
  return scores.length?(direction==='asc'?Math.min(...scores):Math.max(...scores)):null;
}
