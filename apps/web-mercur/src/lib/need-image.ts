
/** User-triggered reference compression only, never a generated or substituted product photo. */
export const MAX_NEED_IMAGE_BYTES=256*1024;
export const MAX_NEED_IMAGES=3;
const MAX_INPUT_BYTES=12*1024*1024;
export async function normalizeNeedImage(file:File):Promise<string>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<=0||file.size>MAX_INPUT_BYTES)throw new Error('Chỉ chọn ảnh JPG, PNG hoặc WebP tối đa 12 MB.');
 let image:ImageBitmap|HTMLImageElement;
 let dispose:()=>void;
 try{
  if(typeof createImageBitmap!=='function')throw new Error('Unsupported');
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});image=bitmap;dispose=()=>bitmap.close();
 }catch{
  const url=URL.createObjectURL(file);
  try{const element=new Image();await new Promise<void>((resolve,reject)=>{element.onload=()=>resolve();element.onerror=()=>reject(new Error('Không đọc được ảnh.'));element.src=url});image=element;dispose=()=>URL.revokeObjectURL(url);}
  catch(error){URL.revokeObjectURL(url);throw error;}
 }
 try{
  if(image.width<=0||image.height<=0)throw new Error('Không đọc được kích thước ảnh.');
  const initial=Math.min(1,1600/Math.max(image.width,image.height));
  const surface=document.createElement('canvas');
  const context=surface.getContext('2d',{alpha:false});
  if(!context)throw new Error('Thiết bị chưa hỗ trợ xử lý ảnh.');
  let scale=initial;
  for(let sizeStep=0;sizeStep<5;sizeStep++){
   surface.width=Math.max(1,Math.round(image.width*scale));surface.height=Math.max(1,Math.round(image.height*scale));
   context.fillStyle='#fff';context.fillRect(0,0,surface.width,surface.height);context.drawImage(image,0,0,surface.width,surface.height);
   for(const quality of [0.88,0.76,0.64,0.52]){
    const blob=await new Promise<Blob|null>(resolve=>surface.toBlob(resolve,'image/jpeg',quality));
    if(blob&&blob.size<=MAX_NEED_IMAGE_BYTES&&blob.size>0){
     const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
     for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
     return btoa(binary);
    }
   }
   scale*=.78;
  }
  throw new Error('Ảnh quá lớn sau khi nén. Hãy chọn ảnh khác.');
 }finally{dispose();}
}
