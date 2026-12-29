"""Compiles the shader of the city for Direct3D 12 without Unity: python -I test_shader.py <Unity project> <folder that holds HDRP's Packages/> <dxc> [name filter]

Runs Editor/ShibuyaShaderText.cs with dotnet, then every pass of the result through DXC in the keyword sets the city uses. HDRP's own Lit goes through the same test for comparison."""
import os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
KIT, GFX, DXC = (os.path.abspath(a) for a in sys.argv[1:4]); only = sys.argv[4] if len(sys.argv) > 4 else ''; W = tempfile.mkdtemp(prefix='shibuya_shader_'); LIT = GFX + '/Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/'
def generate():
    g = W + '/gen'; os.makedirs(g); open(g + '/gen.csproj', 'w').write(f'<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework></PropertyGroup><ItemGroup><Compile Include="{KIT}/Assets/Shibuya/Editor/ShibuyaShaderText.cs"/></ItemGroup></Project>')
    open(g + '/P.cs', 'w').write('using System.IO; class P { static void Main(string[] a) { File.WriteAllText(a[1] + "/ShibuyaSurface.shader", ShibuyaShaderText.Shader(File.ReadAllText(a[0] + "Lit.shader"))); File.WriteAllText(a[1] + "/ShibuyaPeople.shader", ShibuyaShaderText.Shader(File.ReadAllText(a[0] + "Lit.shader"), "People")); File.WriteAllText(a[1] + "/ShibuyaCar.shader", ShibuyaShaderText.Shader(File.ReadAllText(a[0] + "Lit.shader"), "Car")); File.WriteAllText(a[1] + "/ShibuyaCarProperties.hlsl", ShibuyaShaderText.Properties(File.ReadAllText(a[0] + "LitProperties.hlsl"), "Car")); File.WriteAllText(a[1] + "/ShibuyaPeopleProperties.hlsl", ShibuyaShaderText.Properties(File.ReadAllText(a[0] + "LitProperties.hlsl"), "People")); File.WriteAllText(a[1] + "/ShibuyaProperties.hlsl", ShibuyaShaderText.Properties(File.ReadAllText(a[0] + "LitProperties.hlsl"))); } }')
    d = W + '/inc/Assets/Shibuya/Generated'; os.makedirs(d); open(W + '/inc/UnityRayTracingMeshUtils.cginc', 'w').write(MESH); os.symlink(KIT + '/Assets/Shibuya/Shaders', W + '/inc/Assets/Shibuya/Shaders'); subprocess.run(['dotnet', 'run', '--project', g, '--', LIT, d], check=True, capture_output=True, text=True); return d + '/ShibuyaSurface.shader', d + '/ShibuyaPeople.shader', d + '/ShibuyaCar.shader'
# Unity's own include file is not public: the same names, for compiling only
MESH = '''#ifndef UNITY_RAY_TRACING_MESH_UTILS
#define UNITY_RAY_TRACING_MESH_UTILS
#define kVertexAttributePosition 0
#define kVertexAttributeNormal 1
#define kVertexAttributeTangent 2
#define kVertexAttributeColor 3
''' + ''.join(f'#define kVertexAttributeTexCoord{i} {4 + i}\n' for i in range(8)) + '''ByteAddressBuffer unity_MeshStandIn;
uint3 UnityRayTracingFetchTriangleIndices(uint i) { return unity_MeshStandIn.Load3(i * 12); }
float2 UnityRayTracingFetchVertexAttribute2(uint v, uint a) { return asfloat(unity_MeshStandIn.Load2(v * 64 + a)); }
float3 UnityRayTracingFetchVertexAttribute3(uint v, uint a) { return asfloat(unity_MeshStandIn.Load3(v * 64 + a)); }
float4 UnityRayTracingFetchVertexAttribute4(uint v, uint a) { return asfloat(unity_MeshStandIn.Load4(v * 64 + a)); }
bool UnityRayTracingHasVertexAttribute(uint a) { return unity_MeshStandIn.Load(a) != 0; }
#endif
'''
def passes(path):
    t = open(path, encoding='utf-8-sig').read(); head = re.search(r'HLSLINCLUDE(.*?)ENDHLSL', t, re.S)[1]; return {re.search(r'Name "([^"]+)"', b)[1]: head + '\n' + re.search(r'HLSLPROGRAM(.*?)ENDHLSL', b, re.S)[1] for b in re.split(r'\n\s*Pass\s*\n?\s*\{', t)[1:] if 'HLSLPROGRAM' in b}
BASE = ['SHADER_API_D3D11', 'SHADER_API_D3D12', 'SHADER_API_DESKTOP', 'SHADER_TARGET=50', 'UNITY_VERSION=60007001', 'UNITY_COMPILER_DXC', 'UNITY_REVERSED_Z', 'UNITY_UV_STARTS_AT_TOP', 'UNITY_ENABLE_REFLECTION_BUFFERS', 'PLATFORM_SUPPORTS_NATIVE_RENDERPASS']
SETS = {'GBuffer': [['DECALS_OFF'], ['DECALS_3RT', 'PROBE_VOLUMES_L1', 'RENDERING_LAYERS'], ['DECALS_4RT', 'DECAL_SURFACE_GRADIENT', 'PROBE_VOLUMES_L2'], ['DECALS_OFF', 'DOTS_INSTANCING_ON', 'USE_LEGACY_LIGHTMAPS', 'PROBE_VOLUMES_L1'], ['DECALS_OFF', 'INSTANCING_ON'], ['DECALS_OFF', 'DEBUG_DISPLAY']], 'DepthOnly': [[], ['WRITE_NORMAL_BUFFER'], ['WRITE_NORMAL_BUFFER', 'WRITE_DECAL_BUFFER'], ['DOTS_INSTANCING_ON', 'USE_LEGACY_LIGHTMAPS']], 'MotionVectors': [['WRITE_NORMAL_BUFFER'], ['WRITE_NORMAL_BUFFER', 'WRITE_DECAL_BUFFER_AND_RENDERING_LAYER']], 'ShadowCaster': [[], ['DOTS_INSTANCING_ON', 'USE_LEGACY_LIGHTMAPS']],
    'Forward': [['SCREEN_SPACE_SHADOWS_OFF', 'DECALS_3RT', 'PUNCTUAL_SHADOW_MEDIUM', 'DIRECTIONAL_SHADOW_MEDIUM', 'AREA_SHADOW_MEDIUM', 'USE_CLUSTERED_LIGHTLIST', 'PROBE_VOLUMES_L1']], 'IndirectDXR': [['DECALS_OFF', 'PROBE_VOLUMES_L1']], 'ForwardDXR': [['PROBE_VOLUMES_L1']]}
SKIP = {'FullScreenDebug', 'SubSurfaceDXR', 'DebugDXR', 'RayTracingPrepass'}; KINDS = dict(SURFACE=[], VARIANT=[], SIGN=[], WINDOW=[], LEAF=['_DOUBLESIDED_ON']); PEOPLE = dict(BODY=['_MATERIAL_FEATURE_SUBSURFACE_SCATTERING'], HEAD=['_MATERIAL_FEATURE_SUBSURFACE_SCATTERING'], STRANDS=['_ALPHATEST_ON'])
def whole(path):
    """every SubShader has at least one pass and all brackets close: Unity's own parser wants both"""
    t = re.sub(r'//[^\n]*', '', re.sub(r'HLSL(INCLUDE|PROGRAM).*?ENDHLSL', '', open(path, encoding='utf-8-sig').read(), flags=re.S)); assert t.count('{') == t.count('}'), path + ': brackets'
    for m in re.finditer(r'SubShader\s*\{', t):
        d, i = 1, m.end()
        while d: d += {'{': 1, '}': -1}.get(t[i], 0); i += 1
        assert re.search(r'\bPass\b', t[m.end():i]), path + ': SubShader without a pass'
def compile(job):
    title, code, stage, defs = job; ray = stage == 'lib'; entry = re.search(r'#pragma ' + dict(vs='vertex', ps='fragment').get(stage, 'none') + r'\s+(\w+)', code); f = f'{W}/{abs(hash((title, stage, tuple(defs))))}.hlsl'
    text = re.sub(r'#include_with_pragmas', '#include', code); text = re.sub(r'(?m)^\s*#pragma (?!once|warning|pack).*$', '', text); open(f, 'w').write(text)
    d = BASE + defs + [dict(vs='SHADER_STAGE_VERTEX', ps='SHADER_STAGE_FRAGMENT', lib='SHADER_STAGE_RAY_TRACING')[stage]] + ['UNITY_INSTANCING_ENABLED'] * ('INSTANCING_ON' in defs) + ['UNITY_DOTS_INSTANCING_ENABLED'] * ('DOTS_INSTANCING_ON' in defs)
    r = subprocess.run([DXC, '-T', 'lib_6_5' if ray else stage + '_6_5', *([] if ray else ['-E', entry[1]]), '-HV', '2018', '-Zpc', '-flegacy-macro-expansion', '-I', W + '/inc', '-I', GFX, '-Wno-everything', *[x for v in d for x in ('-D', v if '=' in v else v + '=1')], f, '-Fo', '/dev/null'], capture_output=True, text=True, env=dict(os.environ, LD_LIBRARY_PATH=os.path.dirname(DXC) + '/../lib'))
    bad = [l.replace(W, '').replace(GFX, '') for l in r.stderr.splitlines() if 'error' in l.lower()]; return title, stage, defs, r.returncode, bad
def main():
    jobs = []; city, people, car = generate(); whole(city); whole(people); whole(car)
    for label, path, kinds in (('Lit', LIT + 'Lit.shader', {'': []}), ('City', city, KINDS), ('People', people, PEOPLE), ('Car', car, {'': []})):
        P = passes(path); print(label, 'passes:', ' '.join(P))
        for name, code in P.items():
            if name in SKIP or name.startswith('Transparent') and label == 'Lit': continue
            for kind, extra in kinds.items():
                for i, keys in enumerate(SETS.get(name, [[]])):
                    if kind not in ('', 'SURFACE', 'VARIANT') and i > 1: continue
                    for stage in (['lib'] if name.endswith('DXR') else ['vs', 'ps']): jobs.append((f'{label} {name} {kind}', code, stage, keys + extra + (['_KIND_' + kind] if kind else [])))
    jobs = [j for j in jobs if only in j[0]]
    with ThreadPoolExecutor(4) as ex: out = list(ex.map(compile, jobs))
    fail = [o for o in out if o[3]]; seen = set()
    for t, s, d, _, bad in fail:
        key = (bad[:1] or ['?'])[0]
        if key not in seen: seen.add(key); print('FAIL', t, s, ' '.join(d)); [print('    ', b[:230]) for b in bad[:3]]
    print(f'{len(out)} variants compiled, {len(fail)} failed'); return 1 if fail else 0
if __name__ == '__main__': sys.exit(main())
