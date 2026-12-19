export function isRetiredMusicKey(key){
  return key==='underpassWrongSideTrack';
}

export function migrateRetiredMusicValue(name,value){
  if(name==='underpassBoomboxTrack'){
    return value==='artifacts'||value==='file:Wrong Side of da Tracks.mp3'?'playlist':value;
  }
  if(!['underpassAlienMemory','underpassPersonality','underpassDiary'].includes(name))return value;
  const saved=JSON.parse(value);
  if(name==='underpassAlienMemory'&&Array.isArray(saved?.learned)){
    saved.learned=saved.learned.filter(entry=>entry?.id!=='music:wrong-side-da-tracks');
  }else if(name==='underpassPersonality'&&Array.isArray(saved?.opinions)){
    saved.opinions=saved.opinions.filter(entry=>entry?.id!=='music:artifacts'&&
      entry?.id!=='music:file:Wrong Side of da Tracks.mp3');
  }else if(name==='underpassDiary'&&Array.isArray(saved)){
    return JSON.stringify(saved.filter(entry=>typeof entry?.text!=='string'||
      !/^(?:.{1,24}: )?(?:New Track Discovered|New Discovery) — Artifacts - Wrong Side of da Tracks(?:\s*\(|\.|$)/.test(entry.text)));
  }
  return JSON.stringify(saved);
}
