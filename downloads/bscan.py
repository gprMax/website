import gprMax

inf = float("inf")  # the invariant axis of a 2D model

scene = gprMax.Scene()
scene.add(gprMax.DomainMode("TM"))
scene.add(gprMax.Domain(p1=(0.240, 0.210, inf)))
scene.add(gprMax.Discretisation(p1=(0.002, 0.002, 0.002)))
scene.add(gprMax.TimeWindow(time=3e-9))

# Soil, with a metal pipe buried 90 mm down
scene.add(gprMax.Material(er=6, se=0, mr=1, sm=0, id="soil"))
scene.add(gprMax.Box(p1=(0, 0, 0), p2=(0.240, 0.170, inf), material_id="soil"))
scene.add(gprMax.Cylinder(p1=(0.120, 0.080, 0), p2=(0.120, 0.080, inf),
                          r=0.010, material_id="pec"))

# A 1.5 GHz source and a receiver, moved 2 mm along the surface each run
scene.add(gprMax.Waveform(wave_type="ricker", amp=1, freq=1.5e9, id="pulse"))
scene.add(gprMax.HertzianDipole(polarisation="z", p1=(0.040, 0.170, inf),
                                waveform_id="pulse"))
scene.add(gprMax.Rx(p1=(0.080, 0.170, inf)))
scene.add(gprMax.SrcSteps(p1=(0.002, 0, 0)))
scene.add(gprMax.RxSteps(p1=(0.002, 0, 0)))

gprMax.run(scenes=[scene], n=60, geometry_fixed=True, outputfile="bscan")
