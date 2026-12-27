"""Small closed ear sculpt. Units on the drawing board are mm.
The tip of the local lateral axis is +X and the face looks along +Z.
"""
from pathlib import Path
import json,math,hashlib,os
from math import sin,cos,pi,exp,hypot
import bpy,bmesh
from mathutils import Vector

root=Path(__file__).resolve().parent
scratch=root.parent/'.scratch'/'auricle'
scratch.mkdir(parents=True,exist_ok=True)
outputs=[root/'Auricle.blend',root.parent/'src/scene/auricle.glb',root/'auricle.json']
def digest(p):
    if p.exists():return hashlib.sha256(p.read_bytes()).hexdigest()
before=[digest(p) for p in outputs]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
sc.unit_settings.length_unit='MILLIMETERS'
def gauss(n):return exp(-n*n)
def smooth(x):
    t=min(1,max(0,x))
    return t*t*(3-2*t)
def ridge(z,y,path,w):
    d=100000
    for (z1,y1),(z2,y2) in zip(path,path[1:]):
        a,b=z2-z1,y2-y1
        t=min(1,max(0,((z-z1)*a+(y-y1)*b)/(a*a+b*b)))
        d=min(d,(z-z1-a*t)**2+(y-y1-b*t)**2)
    return exp(-d/w**2)
def surface(d,a,back):
    longitudinal=d*sin(a)
    # The lower lobe is narrower and displaced slightly toward the cheek.
    y=longitudinal*(28+1.35*sin(a))+.94*d*d*cos(a)
    z=d*cos(a)*(13.94+2.65*longitudinal-1.3*longitudinal**2)-.151*y
    z+=.98*gauss((y+20)/6)*d*d
    loose=smooth((-y-10)/12)
    shell=gauss((d-.838)/.123)*(1-loose)
    groove=gauss((d-.66)/.106)*(1-loose)*smooth((2-z)/6)
    concha=gauss((z-1.5)/5.6)*gauss((y+1.7)/8)
    opening=gauss((z-3.6)/2.12)*gauss((y+3.4)/3.88)
    fork=ridge(z,y,[(1,-12),(-4.5,-8.9),(-6.6,-2),(-6,6),(-8,15.8)],2.41)
    cross=ridge(z,y,[(-6,6.5),(0,10),(4.8,11.3)],2.35)
    base=ridge(z,y,[(10,11),(9,5),(6,2.8),(.6,3.8)],2.34)
    tragus=gauss((z-7.7)/2.8)*gauss((y+4.3)/4.13)
    fold=4.04*shell-1.47*groove+3.7*max(fork,cross*.85)+3*base+4.26*tragus-3.12*concha-2.1*opening
    lip=smooth((1-d)/.118)
    middle=.954-.218*z+.014*y-2.4*loose
    if back:
        x=middle-8.5*math.sqrt(max(0,1-d*d))-.56*groove*lip
        tone=.678+.063*d
    else:
        x=middle+5.97*math.sqrt(max(0,1-d*d))+(2.29+fold+loose*3.4)*lip
        tone=.866-.28*concha-.253*opening-.192*groove+.101*shell+.076*fork+.038*loose
    return (x*.001,-z*.001,y*.001),(tone,tone*(.844+.118*tone),tone*(.807+.142*tone),1),(.5+z*.024,.5+y*.016)

def sculpt(name,N,steps):
    points=[];faces=[];hues=[];uvs=[]
    def push(r,a,back):
        p,c,uv=surface(r,a,back)
        points.append(p);hues.append(c);uvs.append(uv)
        return len(points)-1
    def loop(r,back):
        return [push(r,i*2*pi/N,back) for i in range(N)]
    centre=push(0,0,False)
    last=None
    for j in range(1,steps+1):
        ring=loop(sin(j/steps*pi/2),False)
        for i,k in enumerate((v+1)%N for v in range(N)):
            if last:faces.append((last[i],ring[i],ring[k],last[k]))
            else:faces.append((centre,ring[i],ring[k]))
        last=ring
    for u in (.975,.87,.65,.343):
        ring=loop(u,True)
        for i in range(N):
            k=(i+1)%N;faces.append((last[i],ring[i],ring[k],last[k]))
        last=ring
    centre=push(0,0,True)
    for i in range(N):faces.append((last[i],centre,last[(i+1)%N]))
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(points,[],faces)
    mesh=bmesh.new();mesh.from_mesh(geo)
    assert all(e.is_manifold for e in mesh.edges)
    bmesh.ops.recalc_face_normals(mesh,faces=mesh.faces[:])
    assert mesh.calc_volume() > 0
    mesh.to_mesh(geo);mesh.free()
    c=geo.color_attributes.new('FoldTint','FLOAT_COLOR','POINT')
    for i,w in enumerate(hues):c.data[i].color=w
    uv=geo.uv_layers.new(name='Cheek')
    for i,e in enumerate(geo.loops):uv.data[i].uv=uvs[e.vertex_index]
    for f in geo.polygons:f.use_smooth=True
    obj=bpy.data.objects.new(name,geo)
    sc.collection.objects.link(obj)
    mat=bpy.data.materials.new('Fold tint');mat.use_nodes=True
    bs=mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Roughness"].default_value=.773
    att=mat.node_tree.nodes.new("ShaderNodeVertexColor");att.layer_name="FoldTint"
    mat.node_tree.links.new(att.outputs["Color"],bs.inputs["Base Color"])
    obj.data.materials.append(mat)
sculpt('Tai',48,19)
sculpt('TaiXa',23,9)
blend,glb,meta=[scratch/p.name for p in outputs]
bpy.ops.wm.save_as_mainfile(filepath=str(blend))
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,export_animations=False,
    export_vertex_color='ACTIVE')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb))
report={'bytes':glb.stat().st_size,'blender':bpy.app.version_string}
for name in ('Tai','TaiXa'):
    ob=bpy.data.objects[name]
    mesh=ob.data
    assert mesh.uv_layers and mesh.color_attributes
    dim=[round(d*1000,3) for d in ob.dimensions]
    report[name]={'size_mm':dim,'triangles':len(mesh.polygons)}
    assert 48<dim[2]<64
meta.write_text(json.dumps(report,indent=2))
print(report)
assert before==[digest(p) for p in outputs]
for a,b in zip([blend,glb,meta],outputs):os.replace(a,b)
