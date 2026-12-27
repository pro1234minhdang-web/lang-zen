import type {BufferAttribute} from 'three';

/** A dense GPU prefix for many copies of one triangle pattern. Keep the
 * addresses of surviving patches stable. New patches take vacant slots
 * first, then fill holes with survivors from the far end of the list.
 * The order is immaterial for opaque surfaces. Vertices, UVs and normals
 * never move. A changed draw count alone requires no upload. */
export function indexLane(attribute:BufferAttribute,starts:Uint32Array,pattern:ArrayLike<number>){
  const data=attribute.array,width=pattern.length;
  const order=new Uint32Array(starts.length);
  const slot=new Int32Array(starts.length).fill(-1);
  const incoming=new Uint32Array(starts.length),wanted=new Uint8Array(starts.length);
  let active=0,added=0,count=0;
  function include(id:number){
    if(wanted[id])return;
    wanted[id]=1;
    if(slot[id]<0)incoming[added++]=id;
    count++;
  }
  let rangeStart=-1,rangeEnd=0;
  // Coalesce gaps smaller than two KiB to bound GL call overhead. This
  // also coalesces a fast turn into a single write for each affected run.
  const gap=2048/data.BYTES_PER_ELEMENT;
  function install(position:number,id:number){
    const offset=position*width,base=starts[id];
    for(let k=0;k<width;k++)data[offset+k]=base+pattern[k];
    order[position]=id;
    slot[id]=position;
    if(rangeStart<0)rangeStart=offset;
    else if(offset>rangeEnd+gap){
      attribute.addUpdateRange(rangeStart,rangeEnd-rangeStart);
      rangeStart=offset;
    }
    rangeEnd=offset+width;
  }
  function commit(){
    let end=active;
    // Release all surplus slots first. An id moved from the tail will
    // get its new address in install().
    for(let k=count;k<active;k++)slot[order[k]]=-1;
    for(let k=0;k<count;k++){
      if(k<active){
        const id=order[k];
        if(wanted[id])continue;
        slot[id]=-1;
      }
      if(added)install(k,incoming[--added]);
      else{
        do{end--}while(end>=count&&!wanted[order[end]]);
        if(end<count)throw Error('Index list underflow');
        install(k,order[end]);
      }
    }
    if(rangeStart>=0){
      attribute.addUpdateRange(rangeStart,rangeEnd-rangeStart);
      attribute.needsUpdate=true;
      rangeStart=-1;
    }
    active=count;
    count=0;
    wanted.fill(0);
    return active*width;
  }
  return {include,commit};
}
