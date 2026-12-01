(function (root) {
  'use strict';
  const SCHEMA = 'nowops.inventory.v3';
  const SECTIONS = ['FRONT', 'COOLER', 'FREEZER', 'DRY STORAGE'];
  const clone = value => JSON.parse(JSON.stringify(value));
  function boundedText(value, maximum) {
    let result='';
    for(const character of String(value == null ? '' : value)) {
      const code=character.charCodeAt(0);
      const safe=character.length===1 && code>=0xd800 && code<=0xdfff ? '\ufffd' : character;
      if(result.length+safe.length>maximum)break;
      result+=safe;
    }
    return result;
  }
  function sha256(text) {
    const bytes = new TextEncoder().encode(text);
    const constants = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const n = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(n); padded.set(bytes); padded[bytes.length] = 128;
    const view = new DataView(padded.buffer); view.setUint32(n - 8, Math.floor(bytes.length / 536870912)); view.setUint32(n - 4, (bytes.length * 8) >>> 0);
    const h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const rotate = (x,n) => (x >>> n) | (x << (32-n));
    for (let offset=0;offset<n;offset+=64) {
      const w = new Uint32Array(64);
      for(let i=0;i<16;i++) w[i]=view.getUint32(offset+i*4);
      for(let i=16;i<64;i++) { const a=w[i-15], b=w[i-2]; w[i]=(w[i-16]+(rotate(a,7)^rotate(a,18)^(a>>>3))+w[i-7]+(rotate(b,17)^rotate(b,19)^(b>>>10)))>>>0; }
      let [a,b,c,d,e,f,g,hh]=h;
      for(let i=0;i<64;i++) {
        const t1=(hh+(rotate(e,6)^rotate(e,11)^rotate(e,25))+((e&f)^((~e)&g))+constants[i]+w[i])>>>0;
        const t2=((rotate(a,2)^rotate(a,13)^rotate(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
        hh=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
      }
      [a,b,c,d,e,f,g,hh].forEach((value,i)=>h[i]=(h[i]+value)>>>0);
    }
    return h.map(x=>x.toString(16).padStart(8,'0')).join('');
  }
  function quantity(raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (!text) return {text:'', value:null, valid:true};
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || text.length>24) return {text,value:null,valid:false};
    const value = Number(text);
    return {text,value,valid:Number.isFinite(value) && value>=0 && value<=1000000000};
  }
  function validDate(date) { return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date+'T00:00:00Z')) && new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date; }
  function csvCell(value) {
    let text = value == null ? '' : String(value);
    if(typeof value==='string' && /^[\s]*[=+@-]/.test(text)) text="'"+text;
    return '"'+text.replace(/"/g,'""')+'"';
  }
  function snapshotCSV(snapshot) {
    const headers=['schema_version','count_id','revision_id','mode','store_id','count_date','inventory_period','counter','submission_status','catalog_sha256','record_type','item_id','item_name','location_id','section','location_name','status','quantity','quantity_text','unit','mode_id','units_per_case','case_equivalent','conversion_status','estimate','conversion_source','notes'];
    const rows=[headers];
    const common=[snapshot.schema_version,snapshot.count_id,snapshot.revision_id,snapshot.mode,snapshot.store_id,snapshot.count_date,snapshot.inventory_period,snapshot.counter,snapshot.submission_status,snapshot.catalog_sha256];
    snapshot.locations.forEach(r=>rows.push(common.concat(['location',r.item_id,r.item_name,r.location_id,r.section,r.location_name,r.status,r.quantity,r.quantity_text,r.unit,r.mode_id,r.units_per_case,r.case_equivalent,r.conversion_status,r.estimate,r.conversion_source,r.notes])));
    snapshot.missing_items.forEach(r=>rows.push(common.concat(['unlisted',r.item_id,r.description,r.id,r.section,'Unlisted stock','unmapped',r.quantity,r.quantity_text,r.unit,'',null,null,'unmapped',false,'Not matched to a catalog item',r.notes])));
    rows.push(common.concat(['count_note','','','','','','',null,'','','',null,null,'',false,'',snapshot.notes]));
    return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
  }
  function transport(snapshot, catalog, maxLength=1400) {
    const groups = new Map(catalog.groups.map(g=>[g.id,g]));
    const meta={v:3,store:snapshot.store_id,date:snapshot.count_date,period:snapshot.inventory_period,by:snapshot.counter,count:snapshot.count_id,rev:snapshot.revision_id,at:snapshot.created_at,cat:snapshot.catalog_sha256,mode:snapshot.mode,status:snapshot.submission_status,notes:snapshot.notes};
    const lines=[JSON.stringify(['META',meta])];
    snapshot.locations.forEach(r=>{
      const g=groups.get(r.location_id);
      lines.push(JSON.stringify(['L',g.code,g.field_ids.indexOf(r.mode_id),r.status==='counted'?'C':r.status==='not_stocked'?'N':r.status==='invalid'?'I':'U',r.quantity_text,r.case_equivalent,r.estimate?'E':r.conversion_status==='unverified_pack_raw_only'?'U':'K']));
    });
    snapshot.missing_items.forEach(r=>lines.push(JSON.stringify(['M',r.id,r.item_id,r.description,r.section,r.quantity_text,r.unit,r.notes])));
    const header=(index,total,hash='0'.repeat(64))=>['INV3','STORE '+snapshot.store_id,'DATE '+snapshot.count_date,'COUNT '+snapshot.count_id,'REV '+snapshot.revision_id,'CAT '+snapshot.catalog_sha256,'MODE '+snapshot.mode,'PART '+index+'/'+total,'SHA256 '+hash,'DATA'].join('\n')+'\n';
    const budget=maxLength-header(999999,999999).length;
    if(budget<128)throw new Error('The message size is too small. Save the count file instead.');
    const wireLines=[];
    lines.forEach((line,recordIndex)=>{
      if(line.length<=budget){wireLines.push(line);return;}
      const pieces=[];let piece='';
      for(const character of line){
        if(JSON.stringify(['F',recordIndex,999999,999999,piece+character]).length>budget){pieces.push(piece);piece='';}
        piece+=character;
      }
      if(piece)pieces.push(piece);
      pieces.forEach((text,index)=>wireLines.push(JSON.stringify(['F',recordIndex,index+1,pieces.length,text])));
    });
    const hash=sha256(wireLines.join('\n'));
    const chunks=[]; let current=[];
    wireLines.forEach(line=>{
      if(current.length && current.concat(line).join('\n').length>budget) {chunks.push(current);current=[];}
      current.push(line);
    });
    if(current.length)chunks.push(current);
    return {protocol:'INV3',payload_sha256:hash,parts:chunks.map((chunk,i)=>header(i+1,chunks.length,hash)+chunk.join('\n'))};
  }
  function create(config, options={}) {
    const catalog=config.catalog, groups=new Map(catalog.groups.map(g=>[g.id,g])), fields=new Map(catalog.fields.map(f=>[f.field_id,f])), items=new Map(catalog.items.map(i=>[i.item_id,i]));
    const now=options.now || (()=>new Date().toISOString());
    const uuid=options.uuid || (()=>root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : 'c'+Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2));
    const storage=options.storage;
    const mode=options.demo?'demo':'live';
    const prefix='nowops.inventory.v3.'+catalog.store_id+'.'+mode+'.';
    let state, saved={ok:false,message:'No changes yet'}, cache=null, preparedBackup=null, confirmedBackup=null;
    const key=date=>prefix+date;
    const fresh=date=>({schema_version:SCHEMA,store_id:catalog.store_id,catalog_sha256:config.catalog_sha256,mode,date,count_id:uuid(),counter:'',notes:'',counts:{},missing_items:[],sequence:0,revision_number:0,updated_at:now()});
    const safeId=value=>typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(value);
    const backupToken=()=>state.count_id+'|'+state.date+'|'+state.sequence;
    const hasWork=record=>record && (record.sequence>0 || record.counter || record.notes || Object.keys(record.counts||{}).length || (record.missing_items||[]).length);
    function needsBackup(message) {const error=new Error(message);error.code='BACKUP_REQUIRED';return error;}
    function checkState(s,date) {
      if(!s || !validDate(date) || s.schema_version!==SCHEMA || s.store_id!==catalog.store_id || s.catalog_sha256!==config.catalog_sha256 || s.mode!==mode || s.date!==date || !safeId(s.count_id) || !s.counts || typeof s.counts!=='object' || Array.isArray(s.counts)) throw new Error('This saved count belongs to a different version. Keep its saved file for review.');
      if(typeof s.counter!=='string' || s.counter.length>80 || typeof s.notes!=='string' || s.notes.length>500 || !Number.isSafeInteger(s.sequence) || s.sequence<0 || !Number.isSafeInteger(s.revision_number) || s.revision_number<0)throw new Error('The saved count contains invalid details.');
      for(const [id,entry] of Object.entries(s.counts)) {
        const g=groups.get(id);
        if(!g || !entry || !g.field_ids.includes(entry.mode_id) || !['uncounted','counted','not_stocked','invalid'].includes(entry.status)) throw new Error('The saved count contains an unrecognized location.');
        const p=quantity(entry.quantity_text);
        if((entry.status==='not_stocked' && p.value!==0) || (entry.status==='counted' && (!p.valid || p.value===null)) || (entry.status==='uncounted' && p.text!=='')) throw new Error('The saved quantity status is inconsistent.');
      }
      if(!Array.isArray(s.missing_items)) throw new Error('Saved unlisted items are invalid.');
      const missingIds=new Set();
      for(const item of s.missing_items){
        if(!item || !safeId(item.id) || missingIds.has(item.id) || !SECTIONS.includes(item.section))throw new Error('Saved unlisted items are invalid or repeated.');
        missingIds.add(item.id);
        for(const [name,limit] of Object.entries({item_id:40,description:100,unit:40,notes:240,quantity_text:24}))if(typeof item[name]!=='string' || item[name].length>limit)throw new Error('Saved unlisted item details are invalid.');
      }
      return s;
    }
    function archives() {
      if(!storage)return [];
      const raw=storage.getItem(prefix+'archives');
      const records=raw?JSON.parse(raw):[];
      if(!Array.isArray(records) || records.some(r=>!r || typeof r.archive_key!=='string' || !r.archive_key.startsWith(prefix+'archive.') || !validDate(r.date)))throw new Error('Previous count versions could not be read. Keep your saved count files.');
      return clone(records);
    }
    function archiveRecord(record) {
      if(!hasWork(record))return;
      if(!storage)throw new Error('Storage unavailable');
      const records=archives(), archiveKey=prefix+'archive.'+uuid(), text=JSON.stringify(record);
      storage.setItem(archiveKey,text);
      if(storage.getItem(archiveKey)!==text)throw new Error('Previous count could not be verified');
      records.unshift({archive_key:archiveKey,date:record.date,counter:record.counter,count_id:record.count_id,saved_at:now(),updated_at:record.updated_at});
      const indexText=JSON.stringify(records);storage.setItem(prefix+'archives',indexText);
      if(storage.getItem(prefix+'archives')!==indexText)throw new Error('Previous count index could not be verified');
    }
    function preserveBeforeReplace(date) {
      let destination=null;
      try{const raw=storage && storage.getItem(key(date));if(raw)destination=checkState(JSON.parse(raw),date);}
      catch(e){throw new Error('The existing count for '+date+' could not be read. It has not been replaced. '+e.message);}
      const currentNeedsArchive=hasWork(state) && (state.date===date || !saved.ok);
      const records=currentNeedsArchive?[state]:[];
      if(hasWork(destination) && !records.some(r=>JSON.stringify(r)===JSON.stringify(destination)))records.push(destination);
      for(const record of records){
        try{archiveRecord(record);}
        catch(e){
          const covered=confirmedBackup===backupToken() && record.date===state.date && record.count_id===state.count_id && record.sequence<=state.sequence;
          if(covered)continue;
          if(record===state)throw needsBackup('This device could not preserve the current count. Save a count file and confirm that you have it before continuing.');
          throw new Error('The existing count for '+date+' could not be preserved. Open that date and save its count file before replacing it.');
        }
      }
    }
    function markBackupPrepared(value) {
      if(!cache || value.count_id!==state.count_id || value.count_date!==state.date || value.revision_id!==cache.value.revision_id || cache.sequence!==state.sequence)throw new Error('Prepare a new count file before confirming a backup.');
      preparedBackup=backupToken();
    }
    function acknowledgeBackup() {
      if(preparedBackup!==backupToken())throw new Error('First use Save count file and check that the latest file is saved. Then try again.');
      confirmedBackup=backupToken();
    }
    function persist() {
      try {
        if(!storage) throw new Error('Storage unavailable');
        const text=JSON.stringify(state); storage.setItem(key(state.date),text);
        if(storage.getItem(key(state.date))!==text) throw new Error('Save verification failed');
        try{storage.setItem(prefix+'last_date',state.date);}catch(e){}
        saved={ok:true,message:'Saved on this device',at:now()};
      } catch(e) {saved={ok:false,message:'Not saved on this device. Save a count file before leaving this page.'};}
      return clone(saved);
    }
    function changed() {state.sequence++;state.updated_at=now();cache=null;preparedBackup=null;confirmedBackup=null;return persist();}
    function selectDate(date) {
      if(!validDate(date))throw new Error('Choose a valid count date.');
      if(state && hasWork(state) && !saved.ok && confirmedBackup!==backupToken())throw needsBackup('This count has not been saved on the device. Save a count file and confirm that you have it before leaving this count.');
      let next=fresh(date), problem='';
      try {const raw=storage && storage.getItem(key(date));if(raw)next=checkState(JSON.parse(raw),date);}catch(e){problem=e.message||'The saved count could not be read.';}
      if(problem)throw new Error(problem+' Download or preserve the existing count before starting again.');
      state=next;cache=null;preparedBackup=null;confirmedBackup=null;saved={ok:true,message:state.sequence?'Saved count restored':'New count — no quantities entered'};
      try {if(!storage)throw new Error('Storage unavailable');storage.setItem(prefix+'last_date',date);}catch(e){saved={ok:false,message:'Device saving is unavailable. Use Save count file regularly.'};}
      return summary();
    }
    function entry(id) {
      const g=groups.get(id);if(!g)throw new Error('Unknown stock location');
      return state.counts[id] || {mode_id:g.default_field_id,quantity_text:'',status:'uncounted'};
    }
    function setCount(id,raw) {
      const current=entry(id), p=quantity(raw);
      state.counts[id]={mode_id:current.mode_id,quantity_text:p.text,status:!p.valid?'invalid':p.value===null?'uncounted':'counted'};
      changed();return describe(id);
    }
    function setMode(id,fieldId) {
      const g=groups.get(id);if(!g || !g.field_ids.includes(fieldId))throw new Error('Choose an available counting unit.');
      state.counts[id]={mode_id:fieldId,quantity_text:'',status:'uncounted'};
      changed();return describe(id);
    }
    function markEmpty(id) {const e=entry(id);state.counts[id]={mode_id:e.mode_id,quantity_text:'0',status:'not_stocked'};changed();return describe(id);}
    function describe(id) {
      const g=groups.get(id), e=entry(id), f=fields.get(e.mode_id), item=items.get(g.item_id), p=quantity(e.quantity_text);
      const status=!p.valid?'invalid':e.status==='not_stocked'?'not_stocked':p.value===null?'uncounted':'counted';
      const cases=p.valid && p.value!==null && f.case_conversion_allowed && Number(f.units_per_case)>0 ? p.value/Number(f.units_per_case) : null;
      return {location_id:g.id,location_code:g.code,item_id:g.item_id,item_name:item.name,section:g.section,location_name:g.label,status,quantity:p.valid?p.value:null,quantity_text:p.text,unit:f.export_unit_label || f.count_unit,mode_id:f.field_id,units_per_case:f.case_conversion_allowed?f.units_per_case:null,case_equivalent:cases,conversion_status:f.conversion_status,estimate:!!f.estimate,conversion_source:f.conversion_provenance,notes:(f.warning_notes||[]).concat(item.identity_note?[item.identity_note]:[]).join(' '),conversion_refs:clone(f.source_refs||[])};
    }
    function summary() {
      const rows=catalog.groups.map(g=>describe(g.id));
      const sections={};SECTIONS.forEach(s=>sections[s]={total:0,completed:0});
      let completed=0,invalid=0,estimates=0,rawOnly=0;
      rows.forEach(r=>{sections[r.section].total++;if(r.status==='counted'||r.status==='not_stocked'){completed++;sections[r.section].completed++;}if(r.status==='invalid')invalid++;if(r.quantity>0&&r.estimate)estimates++;if(r.quantity>0&&r.case_equivalent===null)rawOnly++;});
      const itemComplete=catalog.items.filter(i=>i.group_ids.every(id=>['counted','not_stocked'].includes(describe(id).status))).length;
      return {total:rows.length,completed,left:rows.length-completed,invalid,estimate_locations:estimates,raw_only_locations:rawOnly,items_total:catalog.items.length,items_complete:itemComplete,unlisted_items:state.missing_items.length,sections};
    }
    function setMeta(counter,notes) {state.counter=boundedText(counter,80);state.notes=boundedText(notes,500);return changed();}
    function addMissing() {const item={id:uuid(),item_id:'',description:'',section:'FRONT',quantity_text:'',unit:'each',notes:''};state.missing_items.push(item);changed();return clone(item);}
    function updateMissing(id,patch) {
      const item=state.missing_items.find(x=>x.id===id);if(!item)throw new Error('Unlisted item not found');
      const limits={item_id:40,description:100,unit:40,notes:240};
      for(const name of Object.keys(limits))if(Object.prototype.hasOwnProperty.call(patch,name))item[name]=boundedText(patch[name],limits[name]);
      if(Object.prototype.hasOwnProperty.call(patch,'section')){if(!SECTIONS.includes(patch.section))throw new Error('Choose a storage area.');item.section=patch.section;}
      if(Object.prototype.hasOwnProperty.call(patch,'quantity_text'))item.quantity_text=String(patch.quantity_text).slice(0,24);
      changed();return clone(item);
    }
    function removeMissing(id) {state.missing_items=state.missing_items.filter(x=>x.id!==id);changed();}
    function errors(requireComplete=true) {
      const out=[];
      if(!state.counter.trim())out.push({code:'counter',message:'Enter the name of the person who counted.'});
      if(!validDate(state.date))out.push({code:'date',message:'Choose a valid count date.'});
      const sum=summary();
      if(sum.invalid)out.push({code:'quantity',message:'Correct '+sum.invalid+' invalid quantities. Use a positive number or 0.'});
      if(requireComplete && sum.left)out.push({code:'incomplete',message:sum.left+' stock locations still need a count, 0, or “Not stocked here”.'});
      state.missing_items.forEach(item=>{const q=quantity(item.quantity_text);if(!item.description.trim()||!item.unit.trim()||!SECTIONS.includes(item.section)||!q.valid||q.value===null)out.push({code:'unlisted',id:item.id,message:'Complete the name, quantity, unit and storage area for each unlisted item.'});});
      return out;
    }
    function snapshot(requireComplete=true) {
      const issues=errors(requireComplete);
      if(requireComplete && issues.length)throw new Error(issues.map(x=>x.message).join(' '));
      if(cache && cache.sequence===state.sequence && cache.required===requireComplete)return clone(cache.value);
      state.revision_number++;
      const value={schema_version:SCHEMA,count_id:state.count_id,revision_id:uuid(),revision_number:state.revision_number,created_at:now(),mode,store_id:catalog.store_id,store_name:catalog.store_name,count_date:state.date,inventory_period:state.date.slice(0,7),counter:state.counter.trim(),catalog_version:catalog.version,catalog_sha256:config.catalog_sha256,submission_status:errors(true).length?'draft':'complete',summary:summary(),locations:catalog.groups.map(g=>describe(g.id)),missing_items:state.missing_items.map(m=>Object.assign(clone(m),{quantity:quantity(m.quantity_text).value,status:'unmapped'})),notes:state.notes,delivery_status:'prepared_not_received',validation_errors:issues};
      cache={sequence:state.sequence,required:requireComplete,value:clone(value)};persist();return clone(value);
    }
    function startNew() {
      preserveBeforeReplace(state.date);
      state=fresh(state.date);cache=null;preparedBackup=null;confirmedBackup=null;persist();return summary();
    }
    function restoreArchive(archiveKey) {
      if(!archives().some(r=>r.archive_key===archiveKey))throw new Error('Choose a previous count version.');
      const raw=storage.getItem(archiveKey);if(!raw)throw new Error('This previous count version is unavailable.');
      const next=JSON.parse(raw);checkState(next,next.date);preserveBeforeReplace(next.date);
      state=clone(next);cache=null;changed();return summary();
    }
    function restore(value) {
      if(!value || value.schema_version!==SCHEMA || value.store_id!==catalog.store_id || value.catalog_sha256!==config.catalog_sha256 || value.mode!==mode || !validDate(value.count_date) || !Array.isArray(value.locations))throw new Error('This count file is for another store, version or mode. Keep it for review.');
      if(value.locations.length!==catalog.groups.length)throw new Error('The count file is missing locations.');
      const next=fresh(value.count_date),seen=new Set();next.count_id=value.count_id;next.counter=boundedText(value.counter,80);next.notes=boundedText(value.notes,500);next.revision_number=Number(value.revision_number)||0;
      value.locations.forEach(r=>{const g=groups.get(r.location_id);if(!g||seen.has(g.id)||!g.field_ids.includes(r.mode_id))throw new Error('The count file contains an unknown or repeated location.');seen.add(g.id);const p=quantity(r.quantity_text);if(!p.valid && r.status!=='invalid')throw new Error('The count file contains an invalid quantity.');next.counts[g.id]={mode_id:r.mode_id,quantity_text:p.text,status:r.status};});
      next.missing_items=(value.missing_items||[]).map(m=>({id:String(m.id),item_id:boundedText(m.item_id,40),description:boundedText(m.description,100),section:m.section,quantity_text:String(m.quantity_text==null?'':m.quantity_text).slice(0,24),unit:boundedText(m.unit,40),notes:boundedText(m.notes,240)}));
      checkState(next,value.count_date);preserveBeforeReplace(value.count_date);state=next;cache=null;changed();return summary();
    }
    let initial=options.date||config.default_date;
    if(!options.date)try{const last=storage&&storage.getItem(prefix+'last_date');if(validDate(last||''))initial=last;}catch(e){}
    selectDate(initial);
    return {catalog,mode,entry:id=>clone(entry(id)),state:()=>clone(state),saveStatus:()=>clone(saved),selectDate,setCount,setMode,markEmpty,describe,summary,setMeta,addMissing,updateMissing,removeMissing,errors,snapshot,startNew,restore,archives,restoreArchive,markBackupPrepared,acknowledgeBackup,persist,transport:value=>transport(value,catalog),csv:snapshotCSV,sha256};
  }
  root.NowOpsInventory={SCHEMA,SECTIONS,create,quantity,sha256,snapshotCSV,transport,validDate};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.NowOpsInventory;
})(typeof globalThis!=='undefined'?globalThis:this);
