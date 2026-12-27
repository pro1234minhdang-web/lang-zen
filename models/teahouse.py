"""Original Quán Zen seating and woven pendant. Coordinates in metres, +Z forward in Three."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
from math import sin,cos,pi,sqrt
here=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
mats={}
for name,rgb,gloss,metal in [
 ('elm',(.24,.063,.014),.46,.02),('lacquer',(.022,.13,.10),.33,.05),
 ('reed',(.62,.36,.115),.74,0),('brass',(.96,.52,.12),.26,.78),
 ('piping',(.85,.51,.14),.69,0),('cotton',(.57,.18,.023),.87,0),
 ('light',(1.,.71,.28),.64,0)]:
    mat=bpy.data.materials.new(name);mats[name]=mat
    mat.diffuse_color=(*rgb,1)
    mat.roughness=gloss;mat.metallic=metal
    mat.use_nodes=True
    bs=mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=mat.diffuse_color
    bs.inputs["Roughness"].default_value=gloss
    bs.inputs["Metallic"].default_value=metal
    if name=='light':
        bs.inputs["Emission Color"].default_value=(1,.51,.15,1)
        bs.inputs["Emission Strength"].default_value=1.7
def xyz(p):return (p[0],-p[2],p[1])
class Part:
    def __init__(self,name):
        self.name=name
        self.p=[];self.f=[];self.uv=[];self.slot=[]
    def shell(self,grid,material,around=.6):
        pos=len(self.p);n=len(grid[0]);v=0
        for j,row in enumerate(grid):
            assert len(row)==n
            self.p.extend(xyz(p) for p in row)
            if not j:continue
            step=max((Vector(row[k])-Vector(grid[j-1][k])).length for k in range(n))
            for k in range(n):
                lo=pos+(j-1)*n+k;hi=pos+(j-1)*n+(k+1)%n
                self.f.append((lo,hi,hi+n,lo+n))
                self.slot.append(material)
                self.uv.append([(k*around/n,v),((k+1)*around/n,v),((k+1)*around/n,v+step),(k*around/n,v+step)])
            v+=step
    def tube(self,path,material,r,n=6):
        nodes=[Vector(p[:3]) for p in path];grid=[];a=None
        for j,p in enumerate(nodes):
            tangent=(nodes[min(j+1,len(nodes)-1)]-nodes[max(j-1,0)]).normalized()
            if a==None:a=Vector((1,0,0)) if abs(tangent.x)<.84 else Vector((0,1,0))
            b=tangent.cross(a).normalized()
            a=b.cross(tangent).normalized()
            radius=r if len(path[j])==3 else r*path[j][3]
            grid.append([p+radius*(a*cos(i*2*pi/n)+b*sin(i*2*pi/n)) for i in range(n)])
        self.shell(grid,material,r*2*pi)
    def turn(self,profile,material,n=24,shape=1):
        rows=[]
        def q(x):return math.copysign(abs(x)**shape,x)
        for y,w,d,z in profile:
            rows.append([(w*q(cos(2*pi*i/n)),y,z-d*q(sin(2*pi*i/n))) for i in range(n)])
        self.shell(rows,material,2*pi*max(s[1] for s in profile))
    def make(self):
        m=bpy.data.meshes.new(self.name);m.from_pydata(self.p,[],self.f);m.update()
        assert not m.validate(),self.name
        ob=bpy.data.objects.new(self.name,m);scene.collection.objects.link(ob)
        keys=sorted(set(self.slot))
        for name in keys:m.materials.append(mats[name])
        uv=m.uv_layers.new(name="UVMap")
        for p,material,coords in zip(m.polygons,self.slot,self.uv):
            p.use_smooth=True;p.material_index=keys.index(material)
            for index,pair in zip(p.loop_indices,coords):uv.data[index].uv=pair
        m.calc_loop_triangles()
        return ob,len(m.loop_triangles)
def chair(winged):
    p=Part('Sen' if winged else 'Song')
    wood='elm' if winged else 'lacquer'
    depth=.209 if winged else .228
    shape=.58 if winged else .86
    for x in (-1,1):
        for s in (-1,1):
            p.tube([(x*.228,0,s*.219,.65),(x*.228,.016,s*.219,.79),(x*.217,.07,s*.207,.81),
                    (x*.187,.26,s*.165,1.02),(x*.187,.301,s*.165,1.09),(x*.189,.39,s*.168,1.31)],wood,.021,8)
            p.tube([(x*.228,.014,s*.219),(x*.225,.032,s*.215)],'brass',.0178,8)
        p.tube([(x*.207,.14,-.195),(x*.193,.137,0),(x*.207,.14,.195)],wood,.013)
        p.tube([(-.2,.195,x*.182),(0,.173,x*.16),(.2,.195,x*.182)],wood,.012)
        # A low, splayed rear stile fixes the curved seat to the back hoop.
        p.tube([(x*.185,.305,-.164,1.21),(x*.206,.422,-.166),(x*.215,.587,-.179),(x*.215,.77,-.197)],wood,.021,8)
    p.turn([(.328,.012,.012,0),(.334,.194,.179,0),(.349,.247,depth,0),(.37,.258,depth+.018,0),
            (.394,.255,depth+.015,0),(.399,.016,.016,0)],wood,24,shape)
    p.turn([(.396,.018,.018,0),(.397,.233,depth-.006,0),(.418,.247,depth+.018,.006),(.451,.24,depth+.014,.006),
            (.467,.19,depth-.028,.004),(.47,.117,.115,.005),(.463,.001,.001,0)],'cotton',24,shape)
    p.turn([(.418,.248,depth+.019,.006),(.426,.249,depth+.019,.006)],'piping',24,shape)
    # Woven rail, fanned reeds and steam-bent shoulder bow.
    def arc(span,base,lift,r,mat,offset=.01):
        p.tube([(.284*sin(a),base+lift*cos(a),-.303*cos(a)+offset) for a in [span*(i/9-1) for i in range(19)]],mat,r,8)
    if winged:
        arc(1.98,.709,.167,.024,wood)
        arc(1.95,.708,.138,.007,'brass')
        for s in [-1,1]:
            p.tube([(s*.189,.364,.144,1.21),(s*.221,.475,.137),(s*.251,.563,.131),(s*.259,.652,.132)],wood,.02,8)
        arc(.87,.528,.019,.017,wood)
        for i in range(-6,7):
            a=i*.131
            p.tube([(.214*sin(a),.537,-.277*cos(a)+.011),(.249*sin(a),.58,-.264*cos(a)),
                    (.277*sin(a),.657,-.286*cos(a)+.006),(.284*sin(a),.704+.162*cos(a),-.303*cos(a)+.01)],'reed',.008,5)
        # Bindings at the arm ends.
        for s in [-1,1]:
            for i in range(4):
                a=1.893-i*.043
                p.tube([(s*.284*sin(a+q),.709+.167*cos(a+q),-.303*cos(a+q)+.01) for q in [-.012,.011]],'reed',.026,8)
    else:
        arc(.907,.724,.08,.027,wood)
        arc(.873,.513,.016,.018,wood)
        for a in [-.77,-.586,-.4,-.2,0,.2,.4,.586,.77]:
            p.tube([(.286*sin(a),.52,-.303*cos(a)+.01),(.294*sin(a),.648,-.285*cos(a)+.006),
                    (.284*sin(a),.722+.079*cos(a),-.303*cos(a)+.011)],'reed',.013,6)
        for y in [.581,.631,.681]:
            arc(.844,y,.012,.006,'reed',.014)
    return p.make()
def lamp():
    p=Part('DenMay')
    p.turn([(-.05,.035,.035,0),(-.031,.089,.089,0),(.064,.131,.131,0),(.193,.099,.099,0),
            (.249,.05,.05,0),(.255,.004,.004,0)],'light')
    for i in range(20):
        a=pi*i/10
        def pt(r,y,t):return (r*cos(a+t),y,r*sin(a+t))
        p.tube([pt(.249,0,0),pt(.289,.097,.11),pt(.275,.196,.22),pt(.186,.32,.34),pt(.046,.375,.41)],'reed',.009,5)
    for y,r in [(0,.251),(.035,.266),(.085,.282),(.103,.284),(.169,.279),(.209,.262),(.296,.203),(.332,.152)]:
        p.turn([(y,r,r,0),(y+.009,r,r,0)],'reed')
    p.turn([(.347,.103,.103,0),(.368,.07,.07,0),(.377,.039,.039,0),(.441,.035,.035,0),(.443,.005,.005,0)],'brass',16)
    return p.make()
parts=[chair(True),chair(False),lamp()]
counts={ob.name:n for ob,n in parts}
for i,(obj,n) in enumerate(parts):
    obj.location.x=i*.88;assert n<4100
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Teahouse.blend'),compress=True)
for ob,n in parts:ob.location.x=0
out=here.parent/'src/scene/teahouse.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_cameras=False,export_lights=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
for name,n in counts.items():
    ob=bpy.data.objects[name]
    assert ob.data.uv_layers and len(ob.data.polygons)==n,(name,n,len(ob.data.polygons))
    if name!='DenMay':
        assert min(v.co.z for v in ob.data.vertices)>-.006
        assert .76<max(v.co.z for v in ob.data.vertices)<.93
(here/'teahouse.json').write_text(json.dumps({'triangles':counts,'bytes':out.stat().st_size,'blender':bpy.app.version_string},indent=2))
print(counts)
