"""Rebuild the rock kit and packed material maps in Blender 5.2.
Invoke Blender --background --factory-startup --python models/riverbank.py.
Inputs are the original 1k Poly Haven files listed in scans.json, relative
to .scratch/scans. No network access is used by this script.
"""
import bpy, numpy as np
import json, math, hashlib
from pathlib import Path
from mathutils import Vector
base=Path(__file__).resolve().parent
root=base.parent
out=root/'src'/'scene'/'scans'
out.mkdir(exist_ok=True)
for file in json.loads((base/'scans.json').read_text(encoding='utf8')):
    p=root/file['path']
    assert hashlib.md5(p.read_bytes()).hexdigest()==file['hash'],p

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'.scratch/scans/rock_moss_set_01/rock_moss_set_01.gltf'))
collection=bpy.context.scene.collection
near=bpy.data.collections.new("Near · relief & erosion")
far=bpy.data.collections.new("Far · silhouette")
collection.children.link(near)
collection.children.link(far)
for i,source in enumerate(sorted([o for o in bpy.context.scene.objects if o.type=='MESH'],key=lambda a:a.name)):
    for lod,count,coll in [('Near',2300,near),('Far',300,far)]:
        obj=source.copy()
        obj.data=source.data.copy()
        obj.name=f'Stone{i+1}{lod}'
        coll.objects.link(obj)
        bpy.context.view_layer.objects.active=obj
        mod=obj.modifiers.new('Protect the outline',type='DECIMATE')
        mod.ratio=min(1,count/len(obj.data.polygons))
        mod.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        for poly in obj.data.polygons:poly.use_smooth=True
        if obj.data.has_custom_normals:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        # Both levels must share their foot, origin and axis for stable crossovers.
        box=[Vector(b) for b in source.bound_box]
        centre=sum(box,Vector())/8
        centre.z=min(b.z for b in box)
        for v in obj.data.vertices:v.co-=centre
        obj.location.x=3.7*(i%3)
        obj.location.y=4.4*(i//3)+(0 if lod=='Near' else 10)
        obj.location.z=0
        obj.data.update()
        print(obj.name,len(obj.data.polygons),'triangles',list(obj.dimensions))
    bpy.data.objects.remove(source,do_unlink=True)
for mat in bpy.data.materials:
    mat.use_backface_culling=True
    if mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type=='NORMAL_MAP':n.inputs['Strength'].default_value=.82
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Riverbank.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(out/'outcrops.glb'),export_format='GLB',
    export_animations=False,export_texcoords=True,export_normals=True,export_image_format='AUTO',export_materials='EXPORT')
for name,label,size in [('rock_ground_02','scree',1024),('weathered_brown_planks','planks',768)]:
    d=root/'.scratch/scans'/name
    def pixels(kind,pixels):
        im=bpy.data.images.load(str(d/(kind+'.jpg')))
        im.colorspace_settings.name='Non-Color'
        if pixels!=im.size[0]:im.scale(pixels,pixels)
        data=np.empty(pixels*pixels*4,dtype=np.float32)
        im.pixels.foreach_get(data)
        bpy.data.images.remove(im)
        return data.reshape((pixels,pixels,4))
    def save(suffix,data,jpeg=False):
        width=len(data)
        im=bpy.data.images.new(label+suffix,width=width,height=width,alpha=False)
        im.colorspace_settings.name='Non-Color'
        im.pixels.foreach_set(np.ascontiguousarray(data).reshape(-1))
        im.filepath_raw=str(out/(label+suffix+('.jpg' if jpeg else '.png')))
        im.file_format='JPEG' if jpeg else 'PNG'
        im.save(quality=92)
        bpy.data.images.remove(im)
    save('-albedo',pixels('Diffuse',size),True)
    norm=pixels('nor_gl',size)
    save('-normal',norm,True)
    # 512² red = physical height, green = roughness. Preserve non-colour data.
    combined=pixels('Displacement',512)
    combined[:,:,1]=pixels('Rough',512)[:,:,0]
    combined[:,:,2]=0
    save('-relief',combined)
    print(label,np.percentile(combined[:,:,0],[1,50,99]),np.mean(combined[:,:,1]))
