# Erzeugt den Campingbus für das Spiel als GLB.
# Aufruf: blender-env/bin/python blender/make_van.py  (benötigt das Python-Paket bpy)
# Maße in Metern, Boden bei z=0, Mitte auf x/y=0. Vorne ist +Y in Blender (wird im GLB zu -Z).
import bpy
import math
import os
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'van.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.6, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit > 0:
        bsdf.inputs['Emission Color'].default_value = (*color, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emit
    return m


PAINT = mat('Lack', (0.72, 0.70, 0.65), rough=0.35, metal=0.1)
ACCENT = mat('Streifen', (0.45, 0.12, 0.10), rough=0.4)
TOP = mat('Dachzelt', (0.62, 0.56, 0.44), rough=0.9)
GLASS = mat('Glas', (0.03, 0.04, 0.06), rough=0.05, metal=0.2)
RUBBER = mat('Gummi', (0.02, 0.02, 0.02), rough=0.9)
DARK = mat('Dunkel', (0.07, 0.07, 0.08), rough=0.7)
CHROME = mat('Chrom', (0.8, 0.8, 0.82), rough=0.2, metal=1.0)
RIM = mat('Felge', (0.55, 0.55, 0.58), rough=0.35, metal=0.9)
HEAD = mat('Scheinwerfer', (1.0, 0.92, 0.7), rough=0.2, emit=3.0)
TAIL = mat('Rücklicht', (0.9, 0.05, 0.03), rough=0.3, emit=1.0)
RUST = mat('Gepäck', (0.25, 0.18, 0.12), rough=0.9)


def part(name, loc, size, material, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(scale=True, rotation=False, location=False)
    if bevel > 0:
        b = o.modifiers.new('Fase', 'BEVEL')
        b.width = bevel
        b.segments = 3
        b.limit_method = 'ANGLE'
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=b.name)
    o.data.materials.append(material)
    return o


def cyl(name, loc, radius, depth, material, axis='X'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    if axis == 'X':
        o.rotation_euler = (0, math.radians(90), 0)
    elif axis == 'Y':
        o.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


parts = []

# ---- Karosserie ----
parts.append(part('Unterbau', (0, 0, 1.2), (2.1, 4.9, 1.45), PAINT, bevel=0.10))          # Wanne
parts.append(part('Fahrerhaus', (0, 1.95, 1.45), (2.0, 1.1, 1.3), PAINT, bevel=0.14))     # Nase
parts.append(part('Dach', (0, -0.2, 2.16), (2.02, 4.5, 0.14), PAINT, bevel=0.05))         # Dach
parts.append(part('Aufstelldach', (0, -0.35, 2.52), (1.9, 3.0, 0.34), TOP, bevel=0.08))   # Campingdach
parts.append(part('Streifen_L', (-1.06, -0.1, 1.05), (0.02, 4.7, 0.10), ACCENT))
parts.append(part('Streifen_R', (1.06, -0.1, 1.05), (0.02, 4.7, 0.10), ACCENT))

# Frontscheibe (schräg)
parts.append(part('Frontscheibe', (0, 2.52, 1.78), (1.7, 0.04, 0.62), GLASS, rot=(math.radians(-28), 0, 0)))

# Seitenfenster
for side in (-1, 1):
    parts.append(part(f'Fenster_vorn_{side}', (side * 1.07, 1.15, 1.85), (0.02, 0.62, 0.42), GLASS))
    parts.append(part(f'Fenster_hinten_{side}', (side * 1.07, -0.9, 1.85), (0.02, 1.1, 0.42), GLASS))
    parts.append(part(f'Tuer_Griff_{side}', (side * 1.08, 0.2, 1.35), (0.02, 0.18, 0.05), CHROME))
    parts.append(part(f'Spiegel_{side}', (side * 1.22, 1.45, 1.9), (0.18, 0.08, 0.22), DARK, bevel=0.03))

# Stoßstangen, Kühlergrill
parts.append(part('Stossstange_vorn', (0, 2.62, 0.62), (2.05, 0.16, 0.24), DARK, bevel=0.05))
parts.append(part('Stossstange_hinten', (0, -2.6, 0.62), (2.05, 0.16, 0.24), DARK, bevel=0.05))
parts.append(part('Kuehlergrill', (0, 2.6, 1.2), (0.9, 0.05, 0.32), DARK, bevel=0.03))
parts.append(part('Chromleiste', (0, 2.63, 0.9), (0.9, 0.02, 0.03), CHROME))

# Scheinwerfer und Rücklichter
for side in (-1, 1):
    parts.append(part(f'Scheinwerfer_{side}', (side * 0.72, 2.56, 1.42), (0.32, 0.05, 0.16), HEAD, bevel=0.03))
    parts.append(part(f'Ruecklicht_{side}', (side * 0.92, -2.56, 1.45), (0.22, 0.05, 0.18), TAIL, bevel=0.03))

# Dachträger mit Gepäck
for side in (-1, 1):
    parts.append(part(f'Traeger_{side}', (side * 0.8, -0.3, 2.78), (0.05, 3.4, 0.05), CHROME))
parts.append(part('Dachbox', (0, -0.5, 3.0), (1.3, 1.9, 0.42), RUST, bevel=0.06))

# Abgasrohr
parts.append(cyl('Auspuff', (0.55, -2.6, 0.22), 0.05, 0.25, CHROME, axis='Y'))

# Ersatzrad hinten
parts.append(cyl('Ersatzrad_Reifen', (0, -2.78, 1.2), 0.42, 0.26, RUBBER, axis='Y'))
parts.append(cyl('Ersatzrad_Felge', (0, -2.9, 1.2), 0.26, 0.04, RIM, axis='Y'))

# ---- Räder ----
for (x, y) in [(-0.98, 1.55), (0.98, 1.55), (-0.98, -1.5), (0.98, -1.5)]:
    parts.append(cyl('Reifen', (x, y, 0.42), 0.42, 0.26, RUBBER, axis='X'))
    parts.append(cyl('Felge', (x + (0.14 if x > 0 else -0.14), y, 0.42), 0.27, 0.05, RIM, axis='X'))
    parts.append(cyl('Nabe', (x + (0.17 if x > 0 else -0.17), y, 0.42), 0.09, 0.03, CHROME, axis='X'))
    parts.append(part('Radkasten', (x * 1.02, y, 0.95), (0.22, 0.85, 0.1), DARK, bevel=0.03))

# Alles zu einem Objekt verbinden, Ursprung auf den Boden in der Mitte
bpy.ops.object.select_all(action='DESELECT')
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
van = bpy.context.active_object
van.name = 'Campingbus'
bpy.ops.object.shade_smooth()

# Vorne (+Y) wird im GLB nach -Z gedreht: der Bus steht mit der Front zum Spieler.
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    use_selection=False,
)
print('exportiert nach', os.path.abspath(OUT))
