import {createClient} from "npm:@supabase/supabase-js@2.57.4";
const env=(n:string)=>Deno.env.get(n)||"";
const owner="161ecab1-d1d7-4fef-a089-a7300b9da774",sheet="1lmOdkC1UuwDTB-n8hYoXpY7bLZ6U9wxd3HGvFGFij9w",tab="8.88% Transaction",sheetId=435414992;
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
const base="https://sheets.googleapis.com/v4/spreadsheets/"+sheet;
let busy=false;
async function token(){
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({client_id:env("CFH_GOOGLE_SHEETS_CLIENT_ID")||env("CFH_GOOGLE_CLIENT_ID"),client_secret:env("CFH_GOOGLE_SHEETS_CLIENT_SECRET")||env("CFH_GOOGLE_CLIENT_SECRET"),refresh_token:env("CFH_GOOGLE_SHEETS_REFRESH_TOKEN")||env("CFH_GOOGLE_REFRESH_TOKEN"),grant_type:"refresh_token"})});
 const result=await response.json();if(!response.ok||!result.access_token)throw Error("Google Sheets authorization required");return result.access_token;
}
async function request(access:string,path:string,options:RequestInit={}){const r=await fetch(base+path,{...options,headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("Google Sheets authorization or request failed");return await r.json();}
const range=(a:string)=>"/values/"+encodeURIComponent("'"+tab+"'!"+a);
const str=(x:unknown)=>String(x??"").trim();
async function read(access:string){const result=await request(access,range("A1:G50536"));const rows=result.values||[];while(rows.length&&!rows.at(-1).some((v:unknown,i:number)=>i!==3&&str(v)!==""))rows.pop();return rows;}
function cells(values:unknown[]){return values.map(v=>({userEnteredValue:typeof v==="number"?{numberValue:v}:{stringValue:String(v)}}));}
Deno.serve(async req=>{
 const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
 const reply=(x:unknown,status=200)=>Response.json(x,{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{headers});if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const bearer=req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];if(!bearer)return reply({error:"Unauthorized"},401);
 const {data,error}=await db.auth.getUser(bearer);if(error||data.user?.id!==owner)return reply({error:"Unauthorized"},401);
 if(busy)return reply({error:"Another sync is running"},409);busy=true;
 try{
  const body=await req.json();if(!["read","add","edit"].includes(body.action))return reply({error:"Unknown action"},400);
  const access=await token();let rows=await read(access),savedRow:number|undefined;
  if(body.action==="edit"){
   const index=Number(body.row)-1,old=rows[index];
   if(!Number.isInteger(index)||index<4||!old||!str(old[1])||(!str(old[2])&&!str(old[4]))||JSON.stringify(old)!==JSON.stringify(body.expected)||/has left|^\d+\s+Transactions$/i.test(str(old[4])))return reply({error:"Row changed; refresh before editing"},409);
   const changes=new Map<number,string|number>();
   const date=str(body.date),description=str(body.description),status=str(body.status),amountText=str(body.amount);
   const amount=amountText?Number(amountText):Number(str(old[2]).replaceAll(",",""));
   if(date){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return reply({error:"Invalid date"},400);
    changes.set(1,date);
   }
   if(amountText){
    if(!Number.isFinite(amount)||amount===0||Math.abs(amount)>1e7)return reply({error:"Invalid amount"},400);
    changes.set(2,amount);
   }
   if(description){
    if(description.length>200||/has left|^\d+\s+Transactions$/i.test(description))return reply({error:"Invalid description"},400);
    changes.set(4,description);
   }
   if(status){
    if(!["Valid","Not valid"].includes(status))return reply({error:"Invalid eligibility"},400);
    changes.set(5,status);
   }
   const effectiveStatus=status||str(old[5]);
   if(changes.size){
    const formula=await request(access,range("B"+(index+1)+":F"+(index+1))+"?valueRenderOption=FORMULA");
    const formulas=formula.values?.[0]||[];
    if([...changes.keys()].some(column=>str(formulas[column-1]).startsWith("=")))return reply({error:"A changed cell contains a formula; edit it in Google Sheets"},409);
    if(status&&/^=ROUND\(C\d+\*(8\.88|0\.3)%,2\)$/i.test(str(formulas[2]))) changes.set(3,Math.round(amount*(status==="Valid"?.0888:.003)*100)/100);
    if((amountText||status)&&!str(formulas[2]).startsWith("=")&&["Valid","Not valid",""].includes(effectiveStatus))
     changes.set(3,Math.round(amount*(effectiveStatus==="Not valid"?.003:.0888)*100)/100);
    const requests=[...changes].map(([column,value])=>({updateCells:{start:{sheetId,rowIndex:index,columnIndex:column},rows:[{values:column===3&&str(formulas[2]).startsWith("=")?[{userEnteredValue:{formulaValue:"=ROUND(C"+(index+1)+"*"+(status==="Valid"?"8.88%":"0.3%")+",2)"}}]:cells([value])}],fields:"userEnteredValue"}}));
    await request(access,":batchUpdate",{method:"POST",body:JSON.stringify({requests})});
    rows=await read(access);
   }
  }
  if(body.action==="add"){
   const date=str(body.date)||new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila"}).format(new Date());
   const description=str(body.description),status=str(body.status),amount=str(body.amount)?Number(body.amount):null;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||
      (amount===null?!description:!Number.isFinite(amount)||amount<=0||amount>1e7)||
      description.length>200||/has left|^\d+\s+Transactions$/i.test(description)||!["","Valid","Not valid"].includes(status))
    return reply({error:"Invalid transaction"},400);
   const requests:any[]=[];
   const write=(rowIndex:number,columnIndex:number,values:any[])=>requests.push({updateCells:{start:{sheetId,rowIndex,columnIndex},rows:[{values}],fields:"userEnteredValue"}});
   const formula=(formulaValue:string)=>({userEnteredValue:{formulaValue}});
   // Only populated statement footers are authoritative. Ignore stale zero-count templates.
   const cutoff=(r:unknown[])=>/^[1-9]\d*\s+Transactions?$/i.test(str(r[4]))?Date.parse(str(r[1])+" UTC"):NaN;
   const footers=rows.map((r:unknown[],i:number)=>({i,time:cutoff(r)})).filter((f:any)=>Number.isFinite(f.time)).sort((a:any,b:any)=>a.time-b.time);
   const target=footers.find((f:any)=>f.time>=Date.parse(date));
   let index=rows.length;
   if(target){
    index=target.i-1;
    if(index<5||!/^has left$/i.test(str(rows[index][4]))||!str(rows[index-1][1])||/Transactions?$/i.test(str(rows[index-1][4])))
     return reply({error:"Check statement layout before adding"},409);
    const source=(await request(access,range("B"+(index+1)+":E"+(index+2))+"?valueRenderOption=FORMULA")).values;
    if(source?.[1]?.length!==4)throw Error("Missing statement totals");
    const extend=(v:unknown)=>{
     const text=str(v);
     if(!/^=(?:14078\s*-\s*)?(?:SUM|COUNTA)\([BCD]\d+:[BCD]\d+\)/i.test(text)||!new RegExp(":[BCD]"+index+"\\)","i").test(text))throw Error("Unexpected statement formula");
     return formula(text.replace(/(:[BCD])\d+\)/i,(_,prefix)=>prefix+(index+1)+")"));
    };
    requests.push({insertDimension:{range:{sheetId,dimension:"ROWS",startIndex:index,endIndex:index+1},inheritFromBefore:true}});
    write(index+1,2,[extend(source[0][1])]);
    write(index+2,2,source[1].slice(1,4).map(extend));
   }else{
    // Keep purchases beyond the last known cutoff visible as an open cycle.
    requests.push({insertDimension:{range:{sheetId,dimension:"ROWS",startIndex:index,endIndex:index+1},inheritFromBefore:true}});
   }
   const serial=Date.parse(date)/86400000+25569;
   write(index,1,[...cells([serial]),amount===null?{}:cells([amount])[0],formula("=ROUND(C"+(index+1)+"*"+(status==="Not valid"?"0.3%":"8.88%")+",2)"),...cells([description,status])]);
   requests.push({repeatCell:{range:{sheetId,startRowIndex:index,endRowIndex:index+1,startColumnIndex:1,endColumnIndex:2},cell:{userEnteredFormat:{numberFormat:{type:"DATE",pattern:"mmmm d, yyyy"}}},fields:"userEnteredFormat.numberFormat"}});
   await request(access,":batchUpdate",{method:"POST",body:JSON.stringify({requests})});
   rows=await read(access);
   savedRow=index+1;
   if(!str(rows[index]?.[1])||str(rows[index]?.[4])!==description||Number(str(rows[index]?.[2]).replaceAll(",",""))!==(amount??0))throw Error("Save verification failed");
  }
  const saved=await db.from("cfh_cashback_snapshot").upsert({owner_id:owner,rows,updated_at:new Date().toISOString()});if(saved.error)throw Error("Snapshot save failed");
  return reply({rows,savedRow});
 }catch(error){
  console.warn("[cfh-cashback]",error instanceof Error&&error.message==="Snapshot save failed"?"Snapshot save failed":"Google Sheets request failed");
  return reply({error:"Google Sheets connection unavailable. Authorize spreadsheet access or retry."},502);}finally{busy=false;}
});
