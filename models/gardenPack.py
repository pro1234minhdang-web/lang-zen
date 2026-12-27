"""Make a compact CC0 foods and woodland library in Blender.
Only accepts the local glTFs, buffers and JPEGs recorded in garden-scans.json.
No external scripts, links or drivers. The glTF fruit bounds are in metres.
"""
import bpy,hashlib,shutil,json
import numpy as np
from pathlib import Path
from mathutils import Vector
base=Path(__file__).resolve().parent
root=base.parent
src=root/'.scratch/scans'
work=root/'.scratch/woodland'
dest=root/'src/scene/scans'
work.mkdir(parents=True,exist_ok=True)
for item in json.loads((base/'garden-scans.json').read_text(encoding='utf8')):
    p=(root/item['path']).resolve()
    assert p.is_relative_to(src.resolve()) and hashlib.md5(p.read_bytes()).hexdigest()==item['hash']
    if p.suffix=='.gltf':
        gltf=json.loads(p.read_bytes())
        for f in gltf['images']+gltf['buffers']:assert (p.parent/f['uri']).resolve().is_relative_to(p.parent)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
targets=[base/'Harvest.blend',base/'harvest.json',dest/'harvest.glb']
for t in ['fissures','loam']:
    for m in ['color','normal','grain']:targets.append(dest/f'{t}-{m}.jpg')
def hashfile(p):
    return hashlib.sha256(p.read_bytes()).digest() if p.exists() else ''
saved=list(map(hashfile,targets))
for n,(identifier,label) in enumerate([('lemon','Chanh'),('food_pomegranate_01','Luu')]):
    bpy.ops.import_scene.gltf(filepath=str(src/identifier/(identifier+'.gltf')))
    source=bpy.data.objects[identifier]
    for i,limit in enumerate([1760,362,104]):
        obj=source.copy();obj.data=source.data.copy()
        obj.name=label+str(i);scene.collection.objects.link(obj)
        bpy.context.view_layer.objects.active=obj
        mod=obj.modifiers.new('Peel','DECIMATE')
        mod.ratio=min(1.,limit/len(obj.data.polygons))
        mod.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        for poly in obj.data.polygons:poly.use_smooth=True
        if obj.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
        center=sum([Vector(b) for b in source.bound_box],Vector())/8
        for v in obj.data.vertices:v.co-=center
        obj.location.x=(i-1)*.15
        obj.location.y=.17*n
        obj.location.z=source.dimensions.z/2
    bpy.data.objects.remove(source,do_unlink=True)
for im in bpy.data.images:
    if im.source!='FILE':continue
    if im.packed_file:im.unpack(method='REMOVE')
    im.scale(512,512)
    im.filepath_raw=str(work/(im.name.split('.')[0]+'.jpg'))
    im.file_format='JPEG'
    im.save(quality=93)
    im.reload()
    assert im.size[0]==512,im.name
bpy.ops.file.pack_all()
assert not bpy.data.libraries and not bpy.data.texts
bpy.ops.wm.save_as_mainfile(filepath=str(work/'Harvest.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(work/'harvest.glb'),export_format='GLB',export_image_format='AUTO',
 export_yup=True,export_texcoords=True,export_normals=True,export_animations=False)
for folder,title,size in [('tree_bark_03','fissures',1024),('forest_ground_04','loam',768)]:
    def channel(name,w):
        im=bpy.data.images.load(str(src/folder/(name+'.jpg')))
        im.colorspace_settings.name='Non-Color'
        if w!=im.size[0]:im.scale(w,w)
        a=np.empty(w*w*4,dtype=np.float32)
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        return a.reshape((w,w,4))
    def save(label,data):
        w=len(data)
        im=bpy.data.images.new(label,width=w,height=w,alpha=False)
        im.colorspace_settings.name='Non-Color'
        im.pixels.foreach_set(np.ascontiguousarray(data).reshape(-1))
        im.file_format='JPEG'
        im.filepath_raw=str(work/f'{title}-{label}.jpg')
        im.save(quality=91 if label!='normal' else 94)
        bpy.data.images.remove(im)
    grain=channel('Displacement',512)
    grain[:,:,1]=channel('Rough',512)[:,:,0]
    grain[:,:,2]=np.clip(.65+grain[:,:,0]*.38,0,1)
    save('grain',grain)
    save('color',channel('Diffuse',size))
    save('normal',channel('nor_gl',size))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(work/'harvest.glb'))
report={}
assert all(im.size[0]==512 for im in bpy.data.images if im.source=='FILE'),[(im.name,list(im.size)) for im in bpy.data.images]

for ob in bpy.context.scene.objects:
    if ob.type!='MESH':continue
    assert ob.data.uv_layers and ob.data.materials
    assert any(m.type=='NORMAL_MAP' for m in ob.data.materials[0].node_tree.nodes)
    report[ob.name]={'triangles':len(ob.data.polygons),'size':list(ob.dimensions)}
assert len(report)==6
report['bytes']={p.name:(work/p.name).stat().st_size for p in targets if p.suffix!='.json'}
print(report)
(work/'harvest.json').write_text(json.dumps(report,indent=2))
assert saved==list(map(hashfile,targets))
for p in targets:shutil.copyfile(work/p.name,p)
