"""Two hand-shaped shoe lasts in metres, using the game's neutral ankle.
Ankle joint is 55 mm above the floor. Mirror laterally for the left foot.
"""
from pathlib import Path
import bpy,bmesh,math,json
from math import sin,cos,tau,sqrt,pi,exp
from mathutils import Vector
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
def grey(n):return (n,n,n)
def blend(a,b,t):return tuple(x*(1-t)+y*t for x,y in zip(a,b))
def shape(name,flat):
    verts=[];faces=[];hues=[];uv=[]
    def point(p,c,tex):
        x,y,z=p;verts.append((x*.001,-z*.001,y*.001));hues.append((*c,1));uv.append(tex)
        return len(verts)-1
    def loft(rows,colours,wrap=True):
        last=None
        for j,row in enumerate(rows):
            n=len(row)
            now=[point(v,colours[j],(i/n,j/len(rows))) for i,v in enumerate(row)]
            if last:
                for k in range(0 if wrap else 1,n):
                    faces.append((last[k-1],last[k],now[k],now[k-1]))
            last=now
    def cord(path,w,c,sides=5,loop=False):
        a=Vector((0,1,0));p=list(map(Vector,path));rows=[]
        for i,q in enumerate(p):
            d=(p[min(i+1,len(p)-1)]-p[max(0,i-1)]).normalized()
            if abs(a.dot(d))>.995:a=Vector((1,0,0))
            b=d.cross(a).normalized();a=b.cross(d).normalized()
            rows.append([q+(a*cos(k*tau/sides)+b*sin(k*tau/sides))*w for k in range(sides)])
        if loop:rows.append(rows[0])
        loft(rows,[c]*len(rows))
    def outline(a):
        v=cos(a);u=sin(a)
        # Flat medial last, rounded toe, a narrower waist, flared heel.
        z=59+v*124
        x=u*min(77,46+8*v+26*abs(v)**1.55-6*exp(-((z-50)/27)**2))
        x-=8*(max(0,v)**1.5)+2*(1-v)
        if flat:x*=.928;z*=.975
        return x,z
    def floor(z):
        arch=4*max(0,1-((z-38)/41)**2)**2
        spring=.0035*max(0,z-133)**2
        return -55+arch+spring
    bark=(.071,.038,.021);sole=(.016,.011,.015);thread=(.64,.382,.142)
    cloth=(.184,.028,.042) if flat else (.065,.045,.036)
    border=(.354,.109,.065) if flat else (.149,.085,.043)
    count=40
    xy=[outline(i*tau/count) for i in range(count)]
    # Rolled welt and curved outsole, separate from the sculpted upper.
    rim=[(.001,0,sole),(.942,0,sole),(.985,.73,sole),(1,2.5,sole),(1,8.5,sole),
         (.988,9.5,bark),(1.01,10.3,border),(1.004,12,border),(.983,13,bark),(.92,13,sole)]
    loft([[(x*t,floor(z)+h,58+(z-58)*t) for x,z in xy] for t,h,_ in rim],[c for _,_,c in rim])
    # Blend the vamp into an elliptical ankle opening, with a toe spring.
    def upper(a,k):
        x,z=outline(a)
        opening=.5+.5*cos(a)
        xt=34*sin(a);zt=8+49*cos(a)
        ytop=(21 if flat else 33)-9*opening+4*cos(2*a)
        yp=(-4 if flat else 4)+4.7*cos(a)
        y=yp-16*opening**4
        rings=[(x*.94,floor(z)+12,z*.974),(x*.98,floor(z)+19,z*.987),
          (x*.97,floor(z)+25,z*.977),(x*.932,y-6,lerp(z,zt,.094)),
          (x*.869,y+4,lerp(z,zt,.21)),(lerp(x,xt,.52),lerp(y,ytop,.39),lerp(z,zt,.431)),
          (lerp(x,xt,.75),lerp(y,ytop,.679),lerp(z,zt,.66)),(xt*1.082,ytop-2,zt*1.09),
          (xt*1.037,ytop,zt*1.04),(xt,ytop,zt),(xt*.96,-29,zt*.96),(xt*.003,-30,zt*.003)]
        return rings[k]
    def lerp(a,b,t):return a+(b-a)*t
    rows=[[upper(i*tau/count,k) for i in range(count)] for k in range(12)]
    loft(rows,[sole,cloth,cloth,cloth,cloth,cloth,cloth,border,border,bark,sole,sole])
    cord(rows[8],1.62,thread if flat else border,5,True)
    # Topstitch follows the curved vamp, not a flat decal.
    cord([upper(i*tau/count,4) for i in range(-11,12)],1.11,border)
    for i in range(-9,10):
        a=tau/count*i
        cord([(x,y+.82,z+.37) for x,y,z in (upper(a,4),upper(a+.081,4))],.6,thread,4)
    if flat:
        # Folded ribbon rosé on the vamp, with a raised brass seed.
        for j in range(5):
            a=tau*j/5
            rows=[]
            for k in range(6):
                t=k/5;b=t*pi;radius=2+14*t
                x=-4+radius*sin(a);z=118+radius*cos(a)
                y=5.4-.186*(z-118)+3*sin(b)
                rows.append([(x+cos(a)*4.9*w*sin(b),y-2.8*w*w*sin(b),z-sin(a)*4.9*w*sin(b)) for w in [-1,-.5,0,.5,1]])
            loft(rows,[border,thread,border,border,thread,border],False)
        cord([(-4,2,118),(-4,8,118),(-4,9,118)],3.4,thread,8)
    else:
        # Broad leather saddle with a raised folded edge.
        rows=[]
        for k in range(7):
            row=[]
            for j in range(15):
                a=(j-7)*1.46/7
                p=Vector(upper(a,5));q=Vector(upper(a,6))
                row.append(p.lerp(q,k/6)+Vector((sin(a),2,cos(a))))
            rows.append(row)
        loft(rows,[border,cloth,cloth,bark,cloth,cloth,border],False)
        for i in [0,-1]:cord(rows[i],1.18,border)
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);bm.to_mesh(me);bm.free()
    me.update()
    col=me.color_attributes.new('Leather','FLOAT_COLOR','POINT')
    for item,c in zip(col.data,hues):item.color=c
    layer=me.uv_layers.new(name='Last')
    for i,loop in enumerate(me.loops):layer.data[i].uv=uv[loop.vertex_index]
    for f in me.polygons:f.use_smooth=True
    ob=bpy.data.objects.new(name,me);sc.collection.objects.link(ob)
    m=bpy.data.materials.new(name);m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=(1,1,1,1);bs.inputs["Roughness"].default_value=.48
    att=m.node_tree.nodes.new("ShaderNodeVertexColor");att.layer_name="Leather"
    m.node_tree.links.new(att.outputs["Color"],bs.inputs["Base Color"])
    ob.data.materials.append(m)
shape('HaiSen',True);shape('Moc',False)
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Footwear.blend'))
out=folder.parent/'src/scene/footwear.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_animations=False,
    export_vertex_color='ACTIVE')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
report=dict(bytes=out.stat().st_size,blender=bpy.app.version_string)
for key in ['HaiSen','Moc']:
    m=bpy.data.objects[key].data
    y=min(p.co.z for p in m.vertices)
    assert abs(y+.055)<1e-5 and m.color_attributes and m.uv_layers
    report[key]=dict(triangles=len(m.polygons),floor=y)
(folder/'footwear.json').write_text(json.dumps(report,indent=2))
print(report)
