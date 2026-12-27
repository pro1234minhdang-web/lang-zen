"""Original covered celadon tea cup. Metres, Blender Z up, +Y after glTF conversion."""
from pathlib import Path
import math as m, bpy, random
out=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.fps=24
sc.frame_start=1
sc.frame_end=72
def finish(name,color,metal=0,rough=.24):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    bs=mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
    return mat
jade=finish('Men ngoc',(.242,.586,.444),0,.25)
gilt=finish('Rim',(.88,.508,.135),.72,.33)
tea=finish('Lotus infusion',(.26,.083,.009),0,.19)
# A fine, non-colour tangent-space glaze map. Shape and fluting are in the mesh.
nodes=jade.node_tree.nodes;links=jade.node_tree.links
im=bpy.data.images.new('Fired glaze',128,128)
im.colorspace_settings.name='Non-Color'
rng=random.Random(942)
data=[]
for j in range(128):
    for i in range(128):
        x,y=rng.uniform(-.08,.08),rng.uniform(-.08,.08)
        data.extend([.5+x,.5+y,.5+.5*m.sqrt(1-4*x*x-4*y*y),1])
im.pixels.foreach_set(data);im.pack()
tex=nodes.new('ShaderNodeTexImage');tex.image=im;tex.location=(-720,0)
n=nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.39;n.location=(-375,0)
links.new(tex.outputs['Color'],n.inputs['Color'])
links.new(n.outputs[0],nodes.get('Principled BSDF').inputs['Normal'])
def turn(name,profile,materials,rows=(),flutes=0):
    verts=[];faces=[];res=96
    for r,h in profile:
        for k in range(res):
            a=m.tau*k/res
            rad=r*(1+flutes*m.cos(16*a)*m.sin(h*37)**2)
            verts.append((rad*m.cos(a),rad*m.sin(a),h))
    for j in range(len(profile)-1):
        for k in range(res):
            d=j*res+k;e=j*res+(k+1)%res
            faces.append((d,e,e+res,d+res))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces)
    ob=bpy.data.objects.new(name,mesh);sc.collection.objects.link(ob)
    for mat in materials:mesh.materials.append(mat)
    uv=mesh.uv_layers.new()
    for poly in mesh.polygons:
        j,k=divmod(poly.index,res);poly.use_smooth=True;poly.material_index=int(j in rows)
        for idx,(u,v) in zip(poly.loop_indices,[(0,0),(1,0),(1,1),(0,1)]):
            uv.data[idx].uv=((k+u)/res,(j+v)/(len(profile)-1))
    return ob
turn('Saucer',[(.0001,0),(.047,0),(.078,.009),(.085,.015),(.085,.017),(.081,.018),(.074,.014),(.052,.006),(.0001,.005)],[jade,gilt],[3,4])
turn('LotusCup',[(.0001,.005),(.034,.005),(.035,.009),(.035,.013),(.031,.016),(.039,.023),(.047,.034),(.051,.046),(.052,.063),(.055,.074),(.056,.076),(.055,.078),(.052,.078),(.049,.073),(.047,.052),(.04,.034),(.022,.023),(.0001,.023)],[jade,gilt],[2,10,11],.034)
turn('Tea',[(.0001,.061),(.049,.061),(.049,.065),(.0001,.065)],[tea])
lid=turn('Cover',[(.0001,.078),(.046,.073),(.051,.075),(.052,.078),(.051,.081),(.044,.082),(.034,.09),(.011,.094),(.008,.098),(.014,.105),(.012,.109),(.0001,.111)],[jade,gilt],[3,9],.018)
for frame,x,h,t in [(1,0,0,0),(8,0,0,0),(26,.012,.063,-.14),(48,.035,.074,-.32),(62,.018,.041,-.19),(72,0,0,0)]:
    lid.location=(x,0,h);lid.rotation_euler[1]=t
    lid.keyframe_insert(data_path='location',frame=frame)
    lid.keyframe_insert(data_path='rotation_euler',frame=frame)
lid.animation_data.action.name='OfferTea'
sc.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Celadon.blend'))
target=str(out.parent/'src'/'scene'/'celadon.glb')
bpy.ops.export_scene.gltf(filepath=target,export_format='GLB',export_yup=True,export_animations=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=target)
assert len(bpy.data.actions)>0 and len(bpy.data.objects)>=4
print('Imported',len(bpy.data.actions),'clips',sum(len(ob.data.polygons) for ob in bpy.data.objects if ob.type=='MESH'),'tris')
