"""Build the garden's modular castings in metres, using Blender Z-up coordinates."""
import bpy
import math
from math import sin, cos, pi
from pathlib import Path
from mathutils import Vector, noise
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
TAU = 2*pi
assets = {}
parts = defaultdict(lambda: ([], []))


# A shared seamless micro-roughness map gives the metal and stone distinct worn highlights.
grain_image = bpy.data.images.new("Tool marks and mineral pores", width=128, height=128)
pixels = []
for y in range(128):
    for x in range(128):
        u,v = TAU*x/128,TAU*y/128
        grit=noise.noise_vector(Vector((cos(u)*7+sin(v)*2,sin(u)*7,cos(v)*5)))[0]
        val=.76+.20*grit+.035*cos(29*u+3*sin(v))
        pixels.extend((val,val,val,1))
grain_image.colorspace_settings.name="Non-Color"
grain_image.pixels[:]=pixels
grain_image.pack()

def surface(name, rgb, roughness, metal=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    tex=mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image=grain_image
    scale=mat.node_tree.nodes.new("ShaderNodeMath")
    scale.operation="MULTIPLY"
    scale.inputs[1].default_value=roughness
    mat.node_tree.links.new(tex.outputs["Color"],scale.inputs[0])
    if roughness < .8:
        mat.node_tree.links.new(scale.outputs[0],shader.inputs["Roughness"])
    colors = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    colors.layer_name = "Patina"
    mat.node_tree.links.new(colors.outputs["Color"], shader.inputs["Base Color"])
    return mat


wood = surface("Oiled teak", (.14,.074,.042), .73)
stone = surface("Fossil limestone", (.33,.32,.285), .87)
iron = surface("Verdigris over forged iron", (.084,.143,.13), .39,.71)
brass = surface("Burnished brass", (.68,.42,.15), .31,.78)
silk = surface("Pearl blue linen", (.64,.71,.68), .8)
slate = surface("Rain washed slate", (.16,.19,.20), .88)
moss = surface("Lichen and slate", (.14,.16,.145), .88)
glass = surface("Frosted honey glass", (.92,.58,.25), .32)
bsdf = glass.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Emission Color"].default_value = (1,.48,.16,1)
bsdf.inputs["Emission Strength"].default_value = 2.8


def grid(mat, rows):
    verts, faces = parts[mat]
    base = len(verts)
    n = len(rows[0])
    for j,row in enumerate(rows):
        verts.extend(row)
        if j:
            for i in range(n):
                a = base+(j-1)*n+i
                b = base+(j-1)*n+(i+1)%n
                faces.append((a,b,b+n,a+n))


def turned(profile, mat, x=0, y=0, n=64, flutes=16, depth=.055):
    rows = []
    for z,r in profile:
        row = []
        for i in range(n):
            a = TAU*i/n
            rr = r*(1-depth*(.5+.5*cos(a*flutes))**2)
            row.append((x+rr*cos(a),y+rr*sin(a),z))
        rows.append(row)
    grid(mat,rows)


def wire(points, radius=.018, mat=iron, sides=6):
    pts = [Vector(p) for p in points]
    rows = []
    last = None
    for i,p in enumerate(pts):
        tangent = (pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        if last is None:
            last = Vector((0,1,0)) if abs(tangent.y)<.9 else Vector((1,0,0))
        axis = (last-tangent*tangent.dot(last)).normalized()
        other = tangent.cross(axis)
        rows.append([p+radius*(axis*cos(TAU*j/sides)+other*sin(TAU*j/sides)) for j in range(sides)])
        last = axis
    grid(mat,rows)


def scroll(x,y,z,span,height,side=1):
    pts=[]
    for i in range(41):
        t=i/40
        a=t*2.6*pi
        pts.append((x+side*span*(1-cos(a)*(1-t)**1.55),y,z+height*(sin(a)*(1-t)+t*.48)))
    wire(pts,.012)


def finish(name):
    group = bpy.data.objects.new("sanctuary__"+name,None)
    scene.collection.objects.link(group)
    assets[name]=group
    for mat,(verts,faces) in parts.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        obj=bpy.data.objects.new(name+"_"+mat.name,mesh)
        scene.collection.objects.link(obj)
        obj.parent=group
        mesh.materials.append(mat)
        uv=mesh.uv_layers.new(name="Mineral grain")
        for loop in mesh.loops:
            p=mesh.vertices[loop.vertex_index].co
            uv.data[loop.index].uv=(p.x*2+p.y*.8,p.z*2+p.y*1.3)
        cols=mesh.color_attributes.new(name="Patina",type="BYTE_COLOR",domain="POINT")
        for i,v in enumerate(mesh.vertices):
            p=v.co
            grain=noise.fractal(p*8,1.2,2,3)
            shade=.82+.11*grain+.10*v.normal.z+.035*sin(p.z*114+p.x*7)
            rgb=mat.diffuse_color[:3]
            cols.data[i].color=(*[max(.005,min(1,c*shade)) for c in rgb],1)
        for f in mesh.polygons:
            f.use_smooth=mat not in (stone, slate, moss, wood)
    parts.clear()


turned([(0,.001),(0,.48),(.033,.51),(.073,.51),(.082,.47),(.103,.46),(.12,.43),(.15,.43),(.17,.37)],stone,n=8,depth=0)
turned([(.165,.37),(.19,.39),(.22,.35),(.24,.28),(.28,.265),(.30,.29),(.323,.26),(.61,.22),(.67,.24),(.69,.26),(.71,.255),(.74,.31),(.79,.38),(.80,.41),(.82,.40),(.85,.51),(.875,.60),(.91,.62),(.925,.61)],stone,n=96)
for j in range(20):
    a=TAU*j/20
    wire([((.267+.095*t)*cos(a+.08*sin(pi*t)),(.267+.095*t)*sin(a+.08*sin(pi*t)),.705+.096*t) for t in [k/12 for k in range(13)]],.012,stone)
grid(silk,[[((r+fold*cos(14*a+.7*sin(3*a)))*cos(a),(r+fold*cos(14*a+.7*sin(3*a)))*sin(a),z-drop*(.43+.33*sin(3*a+.4)+.19*cos(5*a)+.05*cos(14*a))) for a in [TAU*j/128 for j in range(128)]] for r,z,fold,drop in [(.001,.945,0,0),(.55,.945,0,0),(.614,.941,.003,.001),(.637,.926,.008,.016),(.642,.90,.016,.092),(.655,.878,.026,.21)]][::-1])
finish("pedestal")

pier=[(-.25,.001),(-.25,.22),(.04,.23),(.065,.21),(.09,.19),(.13,.19),(.165,.15),(.42,.144),(.45,.165),(.47,.18),(.50,.17),(.51,.001)]
turned(pier,stone,n=8,depth=0)
turned([(.48,.12),(.53,.14),(.56,.09),(.60,.068),(.65,.077),(.68,.05),(.91,.045),(.95,.073),(1,.105),(1.04,.18)],iron)
turned([(1.04,.12),(1.08,.14),(1.33,.189),(1.42,.18)],glass,n=24,depth=.018)
for j in range(4):
    a=TAU*j/4+pi/4
    wire([(r*cos(a),r*sin(a),z) for r,z in [(.13,1.02),(.155,1.08),(.20,1.37),(.19,1.43)]],.012,brass)
    scroll(.03*cos(a),.09*sin(a),.966,.075,.055,1 if cos(a)>0 else -1)
turned([(1.41,.185),(1.425,.226),(1.45,.23),(1.47,.203),(1.49,.165),(1.53,.142),(1.57,.082),(1.61,.054)],iron,flutes=8,depth=.085)
turned([(1.59,.051),(1.614,.06),(1.625,.025),(1.66,.044),(1.685,.034),(1.73,.002)],brass,n=32)
finish("lantern")

def square(profile, x=0, y=0, mat=stone, stretch=(1,1)):
    rows = [[(x+dx*r*stretch[0],y+dy*r*stretch[1],z)
             for dx,dy in [(-1,-1),(1,-1),(1,1),(-1,1)]] for z,r in profile]
    grid(mat, rows)
    verts, faces = parts[mat]
    faces.append(tuple(range(len(verts)-4,len(verts))))

bronze = surface("Oxidised bronze", (.30,.18,.085), .44,.72)
vine = surface("Old vine bark", (.09,.075,.048), .89)
pane = surface("Moonlit conservatory glass", (.36,.56,.61), .25)
pane.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value=.19

turned([(-.25,.235),(.045,.235),(.07,.25),(.12,.25),(.155,.213),(.43,.20),
        (.46,.22),(.49,.22),(.52,.18),(.55,.145),(.58,.13)],stone,n=8,depth=0)
turned([(.57,.131),(.595,.14),(.62,.14),(.645,.11),(.68,.105),
        (1.15,.106),(2.1,.099),(3.14,.088),(3.17,.10)],stone,n=128,depth=.105)
turned([(3.15,.106),(3.17,.114),(3.19,.112),(3.20,.095)],bronze)
turned([(3.19,.102),(3.23,.102),(3.28,.12),(3.35,.146),(3.38,.165),(3.41,.16)],stone)
square([(3.40,.15),(3.43,.173),(3.46,.173),(3.48,.185),(3.55,.185)])
wire([(.106*cos(t),.106*sin(t),.67+t*.16) for t in [i*.1 for i in range(154)]],.008,vine)
finish("pavilion_column")

def annulus(profile, mat):
    turned(profile+[profile[0]],mat,n=144,depth=0)

annulus([(3.48,2.71),(3.48,2.99),(3.52,3.01),(3.55,2.98),
         (3.60,2.97),(3.63,2.99),(3.65,2.99),(3.65,2.71)],stone)
annulus([(3.78,2.71),(3.78,2.98),(3.81,3.02),(3.83,3.07),(3.87,3.07),(3.89,2.71)],stone)
for phase in [-1,1]:
    wire([(2.94*cos(a),2.94*sin(a),3.716+phase*.067*cos(36*a))
          for a in [i*TAU/576 for i in range(577)]],.013,bronze)
def roof(t,a):
    r=.20+2.75*cos(t)
    return (r*cos(a),r*sin(a),3.88+1.67*sin(t))

angles=[i*TAU/96 for i in range(96)]
ts=[i*pi/64 for i in range(33)]
grid(pane,[[roof(t,a) for a in angles] for t in ts])
for j in range(12):
    wire([roof(t,j*TAU/12) for t in ts],.032)
for t in [.41,.90]:
    wire([roof(t,a) for a in angles+[TAU]],.018,bronze)
turned([(5.52,.20),(5.55,.235),(5.58,.235),(5.60,.18),(5.78,.155),
        (5.80,.205),(5.84,.175),(5.91,.125),(5.95,.058),(5.99,.04),
        (6.02,.055),(6.05,.033),(6.15,.002)],bronze,n=64,flutes=12,depth=.13)
finish("pavilion_dome")

for side in [-1,1]:
    x=side*1.42
    square([(-.40,.26),(.09,.26),(.12,.25),(.16,.25),(.20,.22),
            (.26,.215),(.29,.20),(1.35,.20),(1.38,.22),(1.41,.22),
            (1.45,.245),(1.48,.245),(1.51,.28),(1.57,.28),(1.59,.265),(1.62,.265)],x)
    for j in range(4):
        a=j*pi/2
        def panel(u,h):
            return (x+.202*cos(a)-u*sin(a),.202*sin(a)+u*cos(a),h)
        outline=[(-.134,.36),(.134,.36),(.134,1.20),(.103,1.28),
                 (-.103,1.28),(-.134,1.20),(-.134,.36)]
        wire([panel(u,h) for u,h in outline],.015,stone,4)
    for y in [-.17,.17]:
        for r in [1.35,1.49]:
            wire([(side*r,y,1.62),(side*r,y,2.06)],.026)
        scroll(x,y,1.79,.15,.20,-side)
for y in [-.17,.17]:
    for r in [1.35,1.49]:
        wire([(r*cos(a),y,2.06+r*sin(a)) for a in [pi*k/72 for k in range(73)]],.027)
for i in range(19):
    a=i*pi/18
    wire([(r*cos(a),y,2.06+r*sin(a)) for r,y in
          [(1.35,-.17),(1.49,-.17),(1.49,.17),(1.35,.17),(1.35,-.17)]],.013)
wire([((1.48+.043*cos(24*a))*cos(a),-.14+.06*sin(24*a),
       2.06+(1.48+.043*cos(24*a))*sin(a)) for a in [pi*k/144 for k in range(145)]],.014,vine)
turned([(3.52,.035),(3.55,.048),(3.58,.023),(3.62,.031),(3.68,.002)],bronze,n=12)
for side in [-1,1]:
    wire([(0,0,3.55),(side*.068,0,3.57),(side*.089,0,3.62),(side*.029,0,3.59)],.011,bronze)
finish("archway")

def fieldstone(x,y,z,rx,ry,height,seed,mat,power):
    rows=[]
    for width,h in [(.88,0),(1,.14),(.98,.75),(.87,1),(.001,1)]:
        row=[]
        for i in range(14):
            a=TAU*i/14+.09
            wobble=1+.064*sin(3*a+seed)+.035*cos(5*a-seed)
            def shape(v):
                return math.copysign(abs(v)**power,v)
            row.append((x+rx*width*wobble*shape(cos(a)),y+ry*width*wobble*shape(sin(a)),
                        z+height*h+.009*width*sin(3*a+seed)))
        rows.append(row)
    grid(mat,rows)
fieldstone(0,0,-.06,.57,.39,.115,1,slate,.72)
finish("stepping_stone")
for course,edges in enumerate([[-.5,-.19,.21,.5],[-.5,-.05,.5],[-.5,-.25,.12,.5]]):
    for j,(left,right) in enumerate(zip(edges,edges[1:])):
        fieldstone((left+right)/2,.012*sin(j+course),-.12+course*.145,
                   (right-left)*.49,.19-.012*course,.153,j*2.3+course,moss,.42)
finish("stone_curb")

for x in [-.68,.68]:
    for side in [-1,1]:
        wire([(x,side*(.24-.10*sin(pi*t)),-.08+.52*t) for t in [k/20 for k in range(21)]],.027)
    wire([(x,-.22,.42),(x,.18,.42),(x,.24,.59),(x,.31,.90)],.028)
    wire([(x,.26-.49*t,.61+.09*sin(pi*t)-.17*t*t) for t in [k/24 for k in range(25)]],.022)
    wire([(x,-.12+.085*(1-t)*cos(2*pi*t),.53+.076*(1-t)*sin(2*pi*t)) for t in [k/32 for k in range(33)]],.012)
for j in range(6):
    y=-.21+j*.078
    z=.443+.021*(y/.21)**2
    square([(z,.98),(z+.009,1),(z+.032,1),(z+.037,.98)],y=y,mat=wood,stretch=(.82,.035))
for j in range(4):
    square([(.56+j*.092,.99),(.635+j*.092,1)],y=.22+j*.02,mat=wood,stretch=(.82,.018))
finish("bench")
turned([(0,.001),(0,.20),(.035,.216),(.065,.198),(.093,.145),(.14,.09),(.20,.085),(.24,.13),(.26,.17),(.30,.19),(.39,.25),(.54,.294),(.58,.28),(.60,.319),(.64,.32),(.65,.277),(.55,.26)],stone,n=96)
for side in [-1,1]:
    scroll(.26*side,0,.48,.069,.126,side)
finish("urn")

enamel=surface("Celadon enamel",(.19,.42,.35),.24,.17)
lapis=surface("Lapis blue enamel",(.095,.21,.31),.26,.24)
turned([(0,.001),(0,.126),(.018,.147),(.04,.15),(.08,.163),(.20,.155),(.245,.135),(.26,.099),(.258,.085),(.24,.082)],enamel)
for z,r in [(.027,.148),(.221,.152),(.258,.10)]:
    turned([(z,r),(z+.008,r+.003)],brass,n=48)
wire([(-.112-.132*sin(t),0,.13+.137*cos(t)) for t in [pi*k/32 for k in range(33)]],.015,brass)
for i in range(30):
    t=i/29
    r=.042-.021*t
    row=[(.115+.21*t+.017*sin(pi*t)+r*cos(a),r*sin(a),.067+.22*t-r*cos(a)*.68) for a in [TAU*k/24 for k in range(24)]]
    if i==0: rows=[]
    rows.append(row)
grid(enamel,rows)
for j in range(12):
    a=TAU*j/12
    wire([((.156+.006*sin(pi*t))*cos(a+.077*sin(TAU*t)),(.156+.006*sin(pi*t))*sin(a+.077*sin(TAU*t)),.07+.12*t) for t in [k/19 for k in range(20)]],.0028,brass)
finish("watering_can")
turned([(0,.001),(0,.157),(.014,.17),(.035,.165),(.052,.153),(.106,.157),(.137,.166),(.144,.161),(.154,.149),(.17,.111),(.174,.001)],lapis,n=96)
for z,r in [(.018,.171),(.123,.164),(.145,.163)]:
    turned([(z,r),(z+.005,r+.002)],brass)
for j in range(18):
    a=TAU*j/18
    wire([(.157*cos(a+.13*sin(t)),.157*sin(a+.13*sin(t)),.083+.026*cos(t)) for t in [TAU*k/20 for k in range(21)]],.0027,brass)
finish("music_box")

path=ROOT/"public/models/night_sanctuary.glb"
bpy.ops.export_scene.gltf(filepath=str(path),export_yup=True)
# Render the exported collection using a single orthographic catalogue camera.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
bpy.ops.import_scene.gltf(filepath=str(path))
layout = {"archway":(-4.15,1,0), "pavilion_column":(-1.75,1,0), "pavilion_dome":(2.55,1,0),
          "pedestal":(-4,-1.45,0),"lantern":(-2,-1.45,0),"urn":(-.75,-1.45,0),
          "bench":(2.55,-3.00,0),"stepping_stone":(.75,-3.15,0),"stone_curb":(4.35,-3.15,0)}
layout.update(watering_can=(-3.05,-2,0),music_box=(-1.41,-2,0))
for name,pos in layout.items():
    bpy.data.objects["sanctuary__"+name].location=pos
column=bpy.data.objects["sanctuary__pavilion_column"]
for j in range(6):
    a=TAU*j/6
    for child in column.children:
        copy=child.copy()
        scene.collection.objects.link(copy)
        copy.parent=None
        copy.location=(2.55+2.86*cos(a),1+2.86*sin(a),0)
bpy.ops.mesh.primitive_plane_add(size=200)
floor=bpy.context.object
floor_mat=bpy.data.materials.new("Slate studio")
floor_mat.diffuse_color=(.048,.072,.085,1)
floor_mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value=(.048,.072,.085,1)
floor.data.materials.append(floor_mat)
scene.world=bpy.data.worlds.new("Studio twilight")
scene.world.color=(.27,.31,.36)
for pos,power,color,size in [((-4,-5,8),1350,(1,.84,.68),5),((3,4,7),1800,(.57,.76,1),5),((4,-4,4),750,(1,.93,.86),4)]:
    bpy.ops.object.light_add(type="AREA",location=pos)
    o=bpy.context.object
    o.rotation_euler=(-o.location).to_track_quat("-Z","Y").to_euler()
    o.data.energy=power
    o.data.color=color
    o.data.shape="DISK"
    o.data.size=size
bpy.ops.object.camera_add(location=(2,-19,8))
cam=bpy.context.object
cam.rotation_euler=(Vector((0,0,2.75))-cam.location).to_track_quat("-Z","Y").to_euler()
cam.data.type="ORTHO"
cam.data.ortho_scale=13
scene.camera=cam
scene.render.engine="CYCLES"
scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.render.threads_mode="FIXED"
scene.render.threads=4
scene.render.resolution_x=1400
scene.render.resolution_y=920
scene.render.resolution_percentage=100
scene.render.filepath=str(ROOT/"scripts/night_sanctuary_qa.png")
bpy.ops.render.render(write_still=True)

