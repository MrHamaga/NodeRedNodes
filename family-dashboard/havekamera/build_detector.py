"""Build the small text comparison table once, off the Pi."""
from pathlib import Path
import hashlib
import shutil
import tarfile
import urllib.request
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

CLASSES = ['a brown rat with a long bare tail', 'a rat', 'a small mouse',
           'a hedgehog', 'a squirrel', 'a cat', 'a fox', 'a bird', 'a rabbit',
           'a dog', 'a person', 'an insect or spider', 'leaves and grass',
           'empty ground', 'a shadow', 'a garden fence', 'a stone', 'a plant']
MODEL = 'https://huggingface.co/Xenova/mobileclip_s0/resolve/757d59c9c6870a76a4b0306f05f5061bca15c39f/'
OUT = Path(__file__).resolve().parents[1] / 'dist' / 'detector77'

def asset(name, url, digest):
    path = Path(name)
    if not path.exists():
        with urllib.request.urlopen(url, timeout=120) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError('Unexpected download: ' + name)
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('Unexpected file: ' + name)
    return path

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True, parents=True)
    asset('tokenizer.json', MODEL+'tokenizer.json', '72ed5c96db5729294468543e4bc75fce14ca63f58e37300290189ba1c1e52b85')
    asset('text_model.onnx', MODEL+'onnx/text_model.onnx', 'f6e9bd5742bfc515889e901634d8a2ff2a57fab8564e4ad3760e800b1a51b77c')
    vision = asset('vision_model.onnx', MODEL+'onnx/vision_model.onnx', '17d3c037b1d488c10c50e09f6009ea5a198caef4e0e8f4ea5617b7cb2d067ac0')
    shutil.copyfile(vision, OUT/vision.name)
    license_file = asset('LICENSE', MODEL+'LICENSE', '18e4e6b95d7272051fabdad125ba0467549c181ef20b7fa0eafbac3825471483')
    shutil.copyfile(license_file, OUT/'LICENSE')
    ort_license = asset('ORT-LICENSE', 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/LICENSE',
                        '2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c')
    shutil.copyfile(ort_license, OUT/'ORT-LICENSE')
    web = asset('ortweb.tgz', 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz',
                'e293551f9d36d003e293d0f2937fee7b3dfdcef76d71d1449b55e2d4157c7aea')
    with tarfile.open(web) as archive:
        for name in ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']:
            (OUT/name).write_bytes(archive.extractfile('package/dist/'+name).read())
    shutil.copyfile(Path(__file__).with_name('worker.js'), OUT/'worker.js')
    tok = Tokenizer.from_file('tokenizer.json')
    tok.enable_padding(length=77, pad_id=0)
    model = ort.InferenceSession('text_model.onnx')
    def unit(v):
        return v / np.linalg.norm(v, axis=-1, keepdims=True)
    table = []
    for label in CLASSES:
        phrases = ['a photo of ' + label, 'a night vision image of ' + label,
                   'a camera trap photo of ' + label + ' in a garden']
        ids = np.array([s.ids for s in tok.encode_batch(phrases)], dtype=np.int64)
        out = model.run(None, {'input_ids': ids})[0]
        table.append(unit(unit(out).mean(axis=0)))
    np.asarray(table, dtype='<f4').tofile(OUT/'labels.bin')
