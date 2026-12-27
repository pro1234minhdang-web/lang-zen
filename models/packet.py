"""A folded red packet and sliding card for the Làng Zen spring greetings."""
import bpy, math, json
from pathlib import Path
from math import pi,sin,cos
from mathutils import Vector
out=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
sc=bpy.context.scene
sc.frame_start=1;sc.frame_end=76;sc.render.fps=30
paints={}
for name,rgb,rough,metal in [
 ('Vermilion',(.64,.019,.028),.58,0),('Crimson',(.283,.007,.013),.67,0),
 ('Cinnabar',(.85,.044,.02),.61,0),('LeafGold',(.97,.563,.117),.32,.68),
 ('Letter',(1.,.816,.46),.83,0),('RedFoil',(.42,.022,.009),.4,.4)]:
    m=bpy.data.materials.new(name);paints[name]=m
    m.diffuse_color=(*rgb,1);m.roughness=rough;m.metallic=metal;m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=m.diffuse_color
    bs.inputs["Metallic"].default_value=metal;bs.inputs["Roughness"].default_value=rough
def v(x,y,z):return (x,-z,y)
def new(name,pos=(0,0,0),parent=None,mesh=None):
    ob=bpy.data.objects.new(name,mesh)
    sc.collection.objects.link(ob);ob.parent=parent;ob.location=v(*pos)
    return ob
def plaque(name,parent,loop,z,t,mat,b=.005):
    d=bpy.data.meshes.new(name)
    n=len(loop)
    verts=[v(x,y,z+zz) for zz in [0,t] for x,y in loop]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    d.from_pydata(verts,[],faces);d.update()
    assert d.polygons[1].normal.y<0,name
    ob=new(name,parent=parent,mesh=d);d.materials.append(paints[mat])
    if b:
        mod=ob.modifiers.new(name='Paper edge',type='BEVEL');mod.width=b;mod.segments=2
        ob.data=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()));ob.modifiers.clear()
    uv=ob.data.uv_layers.new(name="UVMap")
    for p in ob.data.polygons:
        for idx in p.loop_indices:
            x,y,h=ob.data.vertices[ob.data.loops[idx].vertex_index].co
            uv.data[idx].uv=(x/2+.5,h/2.868+.5)
    return ob
def panel(name,parent,x,y,w,h,z,t,mat,b=.005):
    return plaque(name,parent,[(x+i*w/2,y+j*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],z,t,mat,b)
base=new('HongBao')
panel('Back',base,0,0,2,2.859,-.116,.042,'Crimson',.018)
for s in [-1,1]:panel('Fold',base,s*.98,-.046,.041,2.754,-.089,.182,'Crimson',.009)
panel('Foot',base,0,-1.413,2,.042,-.077,.175,'Cinnabar')
plaque('Pocket',base,[(-.997,-1.423),(.997,-1.423),(.997,1.27)]+[(.287*cos(i*pi/20),1.27-.123*sin(i*pi/20)) for i in range(21)]+[(-.997,1.27)],.066,.046,'Vermilion')
for x in (-.925,.925):panel('Edge',base,x,-.069,.017,2.561,.113,.008,'LeafGold',.002)
for i in range(2):
    panel('Hem',base,0,-1.33+i*.048,1.87-.101*i,.014,.113,.007,'LeafGold',.002)
hinge=new('NapGiay',(0,1.423,-.104),base)
panel('Spine',hinge,0,-.011,1.984,.043,-.009,.249,'Cinnabar',.013)
plaque('Flap',hinge,[(-.994,-.749),(-.082,-1.318),(.082,-1.318),(.994,-.749),(.994,0),(-.994,0)],.233,.042,'Cinnabar',.013)
for i in range(2):
    y=-.719+.057*i;lim=.967-.025*i
    plaque('Foil',hinge,[(-lim,y),(-.067,y-.556),(.067,y-.556),(lim,y),(lim,y+.017),(.065,y-.537),(-.065,y-.537),(-lim,y+.017)],.275,.007,'LeafGold',.002)
panel('Foil',hinge,0,-.063,1.916,.024,.275,.007,'LeafGold',.001)
note=new('ThiepChuc',(0,0,0),base)
panel('Card',note,0,0,1.82,2.47,-.036,.061,'Letter',.021)
for x in [-1,1]:
    panel('Line',note,.853*x,0,.012,2.36,.025,.006,'RedFoil',.002)
    panel('Line',note,0,x*1.174,1.719,.014,.025,.006,'RedFoil',.002)
    panel('Gilt',note,.826*x,0,.009,2.305,.025,.005,'LeafGold',.001)
    panel('Gilt',note,0,x*1.148,1.658,.011,.025,.005,'LeafGold',.001)
# Lift the flap, draw the thick card clear of the lip, then bring it in front.
for frame,angle in [(1,0),(5,0),(13,-.61),(24,-2.67),(33,-3.025),(42,-2.87),(76,-2.86)]:
    hinge.rotation_euler[0]=angle;hinge.keyframe_insert(data_path='rotation_euler',frame=frame)
for frame,x,y,z,tilt,lean in [
    (1,0,0,0,0,0),(27,0,0,0,0,0),(34,.012,.22,0,0,0),(53,0,2.694,0,0,0),
    (58,.053,2.834,.347,.07,-.04),(67,.03,1.646,.72,-.092,.018),(76,0,1.06,.671,0,0)]:
    note.location=v(x,y,z);note.rotation_euler=(tilt,-lean,0)
    note.keyframe_insert(data_path='location',frame=frame)
    note.keyframe_insert(data_path='rotation_euler',frame=frame)
# Preserve a straight card path in the pocket with no overshoot.
for layer in note.animation_data.action.layers:
    for strip in layer.strips:
        for bag in strip.channelbags:
            for curve in bag.fcurves:
                for k in curve.keyframe_points:
                    k.handle_left_type='AUTO_CLAMPED';k.handle_right_type='AUTO_CLAMPED'
hinge.animation_data.action.name='LiftFlap'
note.animation_data.action.name='ReadLetter'
sc.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Packet.blend'),compress=True)
target=out.parent/'src'/'game'/'packet.glb'
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,export_animations=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(target))
assert len(bpy.data.actions)>=2
stats={'triangles':sum(len(ob.data.polygons) for ob in bpy.data.objects if ob.type=='MESH'),'clips':[a.name for a in bpy.data.actions],
       'bytes':target.stat().st_size,'blender':bpy.app.version_string}
(out/'packet.json').write_text(json.dumps(stats,indent=2))
print(stats)
