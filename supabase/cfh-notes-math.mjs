const numberPattern=/(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)/y;
const identifierPattern=/[A-Za-z][A-Za-z0-9_]*/y;
const decimal=new Intl.NumberFormat('en-PH',{maximumFractionDigits:8});
const pesos=new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'});

function evaluate(source,variables,previous){
 const expression=(previous?'@':'')+source.trim().replace(/[×÷−]/g,character=>({'×':'*','÷':'/','−':'-'})[character]);
 if(!expression||expression.length>240)return null;
 let index=0;
 function take(pattern){
  while(/\s/.test(expression[index]||''))index++;
  if(typeof pattern==='string'){
   if(expression[index]!==pattern)return false;
   index++;
   return true;
  }
  pattern.lastIndex=index;
  const token=pattern.exec(expression)?.[0];
  if(token)index+=token.length;
  return token;
 }
 function primary(){
  if(previous&&take('@'))return previous;
  if(take('(')){
   const value=sum();
   if(!take(')'))throw Error();
   return value;
  }
  const currency=take('₱');
  const digits=take(numberPattern);
  if(digits)return {value:Number(digits.replaceAll(',','')),currency};
  const name=currency?null:take(identifierPattern);
  if(!variables.has(name))throw Error();
  return variables.get(name);
 }
 function unary(){
  if(take('+'))return unary();
  if(take('-')){const item=unary();return {...item,value:-item.value};}
  const item=primary();
  return take('%')?{...item,value:item.value/100}:item;
 }
 function combine(left,right,operation){
  return {value:operation(left.value,right.value),currency:left.currency||right.currency};
 }
 function product(){
  let left=unary();
  while(true){
   if(take('*'))left=combine(left,unary(),(a,b)=>a*b);
   else if(take('/'))left=combine(left,unary(),(a,b)=>a/b);
   else return left;
  }
 }
 function sum(){
  let left=product();
  while(true){
   if(take('+'))left=combine(left,product(),(a,b)=>a+b);
   else if(take('-'))left=combine(left,product(),(a,b)=>a-b);
   else return left;
  }
 }
 try{
  const result=sum();
  return index===expression.length&&Number.isFinite(result.value)&&Math.abs(result.value)<=1e15?result:null;
 }catch{return null;}
}

const isContinuation=text=>/^[+*\/×÷−-]/.test(text);

export function noteMathResults(text){
 const variables=new Map(),results=[];
 let start=0;
 for(const line of text.split('\n')){
  const segments=line.replaceAll('\u200b',' ').split('=');
  const first=segments[0].trim(),last=segments.at(-1).trim();
  if(segments.length===2&&/^[A-Za-z][A-Za-z0-9_]*$/.test(first)&&last){
   const value=evaluate(last,variables);
   if(value)variables.set(first,value);
   else variables.delete(first);
  }else if(segments.length>1&&(!last||isContinuation(last)||/^(?:g|kg|mg|ml|l|tsp|tbsp|cloves?|pcs?|people|shares?|units?)$/i.test(last))){
   const expression=first.slice(first.lastIndexOf(':')+1).trim().replace(/^[•]\s*/,'');
   const labeled=expression.match(/^[\p{L}][\p{L} _]*\s+(?=₱?\s*(?:\d|\.\d))(.+)$/u);
   let value=evaluate(expression,variables)??(labeled?evaluate(labeled[1],variables):null);
   let offset=start;
   for(let i=0;i<segments.length-1&&value;i++){
    offset+=segments[i].length+1;
    results.push({offset,text:(value.currency?pesos:decimal).format(value.value===0?0:value.value)});
    const next=segments[i+1].trim();
    value=isContinuation(next)?evaluate(next,variables,value):null;
   }
  }
  start+=line.length+1;
 }
 return results;
}

export function displayNoteMath(text){
 for(const result of noteMathResults(text).reverse()){
  const suffix=text.slice(result.offset);
  text=text.slice(0,result.offset)+' '+result.text+(/^[^\s]/.test(suffix)?' ':'')+suffix;
 }
 return text;
}

// Evaluate checklist rows together so variables can be used by later rows.
export function checklistMathResults(items=[]){
 const rows=items.map(item=>item.divider?'':String(item.text||'')),text=rows.join('\n'),results=noteMathResults(text),byId=new Map();let offset=0,index=0;
 for(let i=0;i<items.length;i++){const end=offset+rows[i].length,list=[];while(index<results.length&&results[index].offset<=end){if(results[index].offset>=offset)list.push({...results[index],offset:results[index].offset-offset});index++;}if(list.length)byId.set(items[i].id,list);offset=end+1;}
 return byId;
}
export function displayMathResults(text,results=[]){for(const result of [...results].reverse()){const suffix=text.slice(result.offset);text=text.slice(0,result.offset)+' '+result.text+(/^[^\s]/.test(suffix)?' ':'')+suffix;}return text;}
