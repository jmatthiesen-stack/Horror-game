# Erzeugt Bäume und die Hütte für das Spiel als GLB (public/assets/trees.glb, cabin.glb).
# Aufruf: /home/claude/blender-env/bin/python blender/make_props.py  (Python-Paket bpy)
# Maße in Metern. Boden bei z=0 (Blender-Z ist oben, im GLB wird es y).
# Hütte: Blender-X = Welt-X minus Hüttenmitte, Blender-Y = -(Welt-Z minus Hüttenmitte).
# Die Wände haben exakt die Maße der Kollisions-Blöcke in world.js; die Tür-Lücke bleibt offen.
import bpy
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'public', 'assets')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.8, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1.0)
    b.inputs['Roughness'].default_value = rough
    if emit > 0:
        b.inputs['Emission Color'].default_value = (*color, 1.0)
        b.inputs['Emission Strength'].default_value = emit
    return m


def box(name, loc, size, material, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    if bevel > 0:
        b = o.modifiers.new('Fase', 'BEVEL')
        b.width = bevel
        b.segments = 2
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=b.name)
    o.data.materials.append(material)
    return o


def cone(name, base_z, height, radius, material, verts=9, dx=0.0, dy=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=radius, radius2=0.0, depth=height,
                                    location=(dx, dy, base_z + height / 2))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


def cylinder(name, loc, radius, depth, material, verts=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    return o


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    return o


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True,
                              export_apply=True, use_selection=False)
    print('exportiert', os.path.abspath(path))


# ================= Bäume =================
def make_trees():
    reset()
    bark = mat('Rinde', (0.17, 0.12, 0.08), rough=0.95)
    leaves = mat('Nadeln', (0.05, 0.13, 0.07), rough=0.9)
    leaves2 = mat('Nadeln_dunkel', (0.035, 0.09, 0.05), rough=0.9)

    # Variante A: schlank und hoch
    parts = [cylinder('Stamm', (0, 0, 2.6), 0.2, 5.2, bark, verts=6),
             cone('Krone_1', 2.0, 2.6, 1.8, leaves),
             cone('Krone_2', 3.2, 2.4, 1.4, leaves),
             cone('Krone_3', 4.4, 2.2, 0.95, leaves2)]
    join(parts, 'Kiefer_A')

    # Variante B: breiter, unregelmäßiger
    parts = [cylinder('Stamm', (0, 0, 2.3), 0.26, 4.6, bark, verts=6),
             cone('Krone_1', 1.6, 3.0, 2.1, leaves2, verts=7, dx=0.1),
             cone('Krone_2', 2.9, 2.6, 1.6, leaves, verts=7, dx=-0.08, dy=0.05),
             cone('Krone_3', 4.2, 2.0, 0.9, leaves, verts=7)]
    join(parts, 'Kiefer_B')

    bpy.ops.object.select_all(action='SELECT')
    export(os.path.join(ASSETS, 'trees.glb'))


# ================= Hütte =================
def make_cabin():
    reset()
    wood = mat('Holz', (0.30, 0.19, 0.12), rough=0.9)
    dark_wood = mat('Holz_dunkel', (0.14, 0.09, 0.06), rough=0.85)
    roof = mat('Dach', (0.13, 0.09, 0.07), rough=0.8)
    glow = mat('Fenster_Licht', (1.0, 0.62, 0.28), rough=0.3, emit=2.0)
    glass = mat('Fenster_Glas', (0.05, 0.06, 0.08), rough=0.1)

    parts = []
    # Wände (Maße wie die Kollisionsblöcke in world.js)
    parts.append(box('Rueckwand', (0, 2.6, 1.3), (6.0, 0.3, 2.6), wood))
    parts.append(box('Wand_links', (-3, 0, 1.3), (0.3, 5.0, 2.6), wood))
    parts.append(box('Wand_rechts', (3, 0, 1.3), (0.3, 5.0, 2.6), wood))
    parts.append(box('Front_links', (-1.75, -2.5, 1.3), (2.5, 0.3, 2.6), wood))
    parts.append(box('Front_rechts', (1.625, -2.5, 1.3), (2.75, 0.3, 2.6), wood))
    # Sockel
    parts.append(box('Sockel', (0, 0, 0.1), (6.2, 5.2, 0.2), dark_wood))

    # Satteldach: zwei Dachflächen, die sich am First treffen
    a = math.atan(1.4 / 2.8)
    parts.append(box('Dach_vorn', (0, -1.4, 3.3), (6.5, 3.2, 0.18), roof, rot=(a, 0, 0)))
    parts.append(box('Dach_hinten', (0, 1.4, 3.3), (6.5, 3.2, 0.18), roof, rot=(-a, 0, 0)))
    parts.append(box('First', (0, 0, 4.05), (6.5, 0.25, 0.2), dark_wood))
    parts.append(box('Schornstein', (1.8, 0.8, 3.6), (0.5, 0.5, 1.6), dark_wood))

    # Fenster: leuchtende Scheiben plus Glas
    parts.append(box('Licht_links', (-3.16, 0.0, 1.5), (0.04, 1.2, 0.9), glow))
    parts.append(box('Licht_rechts', (3.16, 0.8, 1.5), (0.04, 0.9, 0.9), glow))
    parts.append(box('Licht_vorn', (-1.6, -2.66, 1.5), (0.9, 0.04, 0.9), glow))
    parts.append(box('Glas_rechts', (3.16, -1.0, 1.5), (0.02, 0.8, 0.9), glass))

    # Veranda
    parts.append(box('Veranda', (0, -3.35, 0.12), (4.0, 1.7, 0.24), dark_wood))
    parts.append(box('Veranda_Dach', (0, -3.35, 2.5), (4.2, 1.9, 0.15), roof))
    for sx in (-1.9, 1.9):
        parts.append(box('Pfosten', (sx, -4.1, 1.2), (0.18, 0.18, 2.4), dark_wood))

    join(parts, 'Huette')
    bpy.ops.object.select_all(action='SELECT')
    export(os.path.join(ASSETS, 'cabin.glb'))


make_trees()
make_cabin()
