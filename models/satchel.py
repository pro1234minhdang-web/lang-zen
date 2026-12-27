"""Pattern for a lined book satchel. Drafted in mm and exported in metres.
The prototype faces +Z in Three. The two eye centres are (+-98,78,0).
The runtime fits a moving strap to those points and to the wearer's shoulder.
"""
from pathlib import Path
from math import pi,tau,sin,cos,exp,copysign
import json,hashlib,os
import bpy,bmesh
from mathutils import Vector

base=Path(__file__).resolve().parent
scratch=base.parent/'.scratch'/'satchel'
scratch.mkdir(exist_ok=True,parents=True)
outputs=[base/'Satchel.blend',base.parent/'src/scene/satchel.glb',base/'satchel.json']
def digest(p):
    if p.exists():return hashlib.sha256(p.read_bytes()).hexdigest()
before=[digest(p) for p in outputs]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'

def color(value):
    return tuple(((int(value[j:j+2],16)/255+.055)/1.055)**2.4 for j in [0,2,4])
class Pieces:
    def __init__(self,name):
        self.name=name
        self.v=[];self.f=[];self.c=[];self.uv=[]
    def point(self,xyz,tint,uv=None):
        x,y,z=xyz
        self.v.append((.001*x,-.001*z,.001*y))
        self.uv.append((x/114,y/114) if uv is None else uv)
        self.c.append((*tint,1.))
        return len(self.v)-1
    def panel(self,rows,cols,fn,loop=False,solid=False):
        prev=None;first=None
        for j in range(rows):
            row=[]
            for i in range(cols):
                a=fn(i,j)
                row.append(self.point(*a))
            if prev is not None:
                for i in range(cols if loop else cols-1):
                    t=(i+1)%cols
                    self.f.append((prev[i],prev[t],row[t],row[i]))
            else:first=row
            prev=row
        if solid:
            self.f.extend([tuple(reversed(first)),tuple(prev)])
    def cord(self,path,r,c,n=6,closed=False):
        p=list(map(Vector,path))
        if closed:p.append(p[0].copy())
        tri=[]
        for i,o in enumerate(p):
            e=(p[(i+1)%(len(p)-1)]-p[(i-1)%(len(p)-1)] if closed
                else p[min(len(p)-1,i+1)]-p[max(0,i-1)]).normalized()
            if not tri:
                x=e.cross(Vector((0,0,1) if abs(e.z)<.94 else (0,1,0))).normalized()
            else:
                x=tri[-1][0];x=(x-x.dot(e)*e).normalized()
            tri.append((x,e.cross(x)))
        def tube(i,j):
            a=tau*i/n;x,y=tri[j]
            q=p[j]+r*(cos(a)*x+sin(a)*y)
            return q,c,(.01*i,.02*j)
        self.panel(len(p),n,tube,True,not closed)
    def bead(self,cent,radius,shade,a=0,n=10):
        def pt(i,j):
            u=tau*i/n;v=pi*(.022+.956*j/6)
            x=radius[0]*sin(v)*cos(u);y=radius[1]*sin(v)*sin(u)
            return (cent[0]+cos(a)*x-sin(a)*y,cent[1]+sin(a)*x+cos(a)*y,cent[2]+radius[2]*cos(v)),shade
        self.panel(7,n,pt,True,True)
    def publish(self,metal=False):
        g=bpy.data.meshes.new(self.name)
        g.from_pydata(self.v,[],self.f);g.update()
        assert not g.validate(verbose=True)
        t=g.uv_layers.new(name='Grain')
        for loop in g.loops:t.data[loop.index].uv=self.uv[loop.vertex_index]
        cols=g.color_attributes.new(name='Dye',type='FLOAT_COLOR',domain='POINT')
        for k,v in enumerate(self.c):cols.data[k].color=v
        bm=bmesh.new();bm.from_mesh(g)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bmesh.ops.triangulate(bm,faces=list(bm.faces))
        bm.to_mesh(g);bm.free();g.update()
        for f in g.polygons:f.use_smooth=True
        ob=bpy.data.objects.new(self.name,g);scene.collection.objects.link(ob)
        mat=bpy.data.materials.new('Brushed brass' if metal else 'Thread and calfskin');mat.use_nodes=True
        bs=mat.node_tree.nodes.get("Principled BSDF")
        bs.inputs["Roughness"].default_value=.279 if metal else .65
        bs.inputs["Metallic"].default_value=.74 if metal else 0.
        att=mat.node_tree.nodes.new("ShaderNodeVertexColor");att.layer_name="Dye"
        mat.node_tree.links.new(att.outputs["Color"],bs.inputs["Base Color"])
        ob.data.materials.append(mat)

hide=Pieces('Case');hardware=Pieces('Clasp');flap=Pieces('Brocade')
chestnut=color('945233');leather=color('572815');piping=color('bf7145')
saddle=color('e8b174');lining=color('493022');gold=color('f6bc5b');dark=color('8a5031')
# Bulging lower corners and the inward pleat of the side gusset.
rings=[(-78,65,13),(-75,78,24),(-70,86,29),(-62,91,32),(-49,95,34),
    (-34,96,35),(-19,96,34),(-3,95,33),(19,94,32),(39,93,31),(52,93,30),
    (56,93,30),(59,91,29),(59,88,26),(56,88,26),(37,87,25),(-48,84,24),(-66,73,17)]
def curve(v):return copysign(abs(v)**.421,v)
def shell(i,j):
    a=tau*i/40;y,rx,rz=rings[j]
    x=rx*curve(sin(a));z=rz*curve(cos(a))
    h=(y+78)/137
    if j<13:
        x*=1-.075*exp(-(z/13)**2)*h**2
        z*=1+.033*sin(x*.066+.4)*h+.034*cos(y*.141+x*.083)*abs(x/95)**4
    c=lining if j>12 else leather if abs(x)>.922*rx else chestnut
    k=.746+.254*min(1,(y+78)/26)
    return (x,y,z),[k*x for x in c],(x/114,y/114)
hide.panel(len(rings),40,shell,True,True)
# Rolled leather piping, with an apron that curls over the top.
for sign in [-1,1]:
    p=[(sign*x,y,z) for y,x,z in [(-69,82,-18),(-70,85,0),(-69,82,18),
        (-60,87,24),(-45,89,27),(-18,89,28),(11,88,27),(37,87,25),(55,87,23)]]
    hide.cord(p,1.7,piping)
    hide.cord([(sign*91,30,-3),(sign*95,52,-1),(sign*98,66,0),(sign*98,70,0)],6,leather,10)
    # Brass D-ring on the same axis used by the simulated webbing.
    hardware.cord([(sign*98,78+10*sin(tau*j/20),9*cos(tau*j/20)) for j in range(20)],2.1,gold,8,True)
    hardware.bead((sign*93,43,4),(4,4,4),gold)
def front(u,v):
    z,y=v
    t=min(1,max(0,(49-y)/64)) if z>0 else 0
    return (u*(86.3-4*t**4),y+17*t**3*u**2-2*t**7*(1-u*u),
        z-5.6*u**4+1.1*sin(4*u+.2)*t)
hem=[(-31,33),(-34,51),(-31,61),(-23,67),(-6,69),(13,69),(28,66),(35,59),
    (37,50),(37.6,44),(38,36),(38.4,28),(38.6,18),(39,8),(39,-1),(39,-9),(38.9,-15)]
def cloth(i,j):
    u=i/24-1
    frontside=j<len(hem); k=j if frontside else 2*len(hem)-1-j
    x,y,z=front(u,hem[k])
    if not frontside:
        z-=2.1 if z>0 else -2.1;y-=1.7
    tint=(.78,.72,.57) if frontside else (.14,.085,.05)
    if abs(u)>.92:tint=(.27,.14,.08)
    return (x,y,z),tint,(x/114,(k/16)*1.6)
flap.panel(len(hem)*2,49,cloth)
for s in [-1,1]:
    hide.cord([front(s,k) for k in hem],2.02,leather)
    hide.cord([front(s*.944,(z+.38,y)) for z,y in hem[8:]],.91,saddle)
def rim(y):return [front(i/20-1,(39.51,y)) for i in range(41)]
hide.cord(rim(-15),2.02,leather)
hide.cord(rim(-9.6),.86,saddle)
hide.cord(rim(42),1.19,saddle)
hide.cord(rim(38),.89,piping)
# Decorative motifs float less than a stitch width above the woven field.
for s in [-1,1]:
    pts=[(s*13,6,40.8),(s*25,13,41),(s*42,18,41),(s*55,29,40),(s*71,31,38.5)]
    hide.cord(pts,1.03,saddle)
    for x,y,off in [(27,16,0),(56,25,.59),(69,12,1.13)]:
        z=41-5*(x/87)**4
        for j in range(5):
            a=tau*j/5+off
            hide.bead((s*x+4*cos(a),y+4*sin(a),z),(3.6,2.64,1.58),saddle,a,6)
        hardware.bead((s*x,y,z+1),(2.33,2.33,1.6),gold,0,7)
    for j in range(7):
        x=s*(19+8*j)
        hide.cord([(x-2,-52,35-(x/96)**4*8.5),(x+2,-52,35-(x/96)**4*8.5)],.71,saddle,5)
hide.cord([(0,-44,36),(0,-26,39.8),(0,-11,40.9),(0,8,39)],7.43,leather,10)
hardware.bead((0,-19,45),(14,16,4),dark,0,16)
hardware.cord([(12*cos(tau*i/22),-19+14*sin(tau*i/22),48) for i in range(22)],1.61,gold,7,True)
hardware.bead((0,-19,50),(7.5,4.8,3.9),gold,.024,12)
hide.publish();hardware.publish(True);flap.publish()
blend,glb,metadata=[scratch/p.name for p in outputs]
bpy.ops.wm.save_as_mainfile(filepath=str(blend))
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,export_animations=False,
    export_vertex_color='ACTIVE')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb))
report={'bytes':glb.stat().st_size,'blender':bpy.app.version_string}
for key in ('Case','Clasp','Brocade'):
    piece=bpy.data.objects[key];geo=piece.data
    assert geo.uv_layers and geo.color_attributes
    lengths=[round(1000*r,2) for r in piece.dimensions]
    assert 158<lengths[0]<221
    report[key]={'dimensions_mm':lengths,'faces':len(geo.polygons),'vertices':len(geo.vertices)}
metadata.write_text(json.dumps(report,indent=2))
print(report)
assert before==[digest(p) for p in outputs]
for a,b in zip([blend,glb,metadata],outputs):os.replace(a,b)
