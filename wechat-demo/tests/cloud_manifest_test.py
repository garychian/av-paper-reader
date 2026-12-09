import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('prepare_cloud', Path(__file__).resolve().parents[1] / 'scripts/prepare_cloud_documents.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ManifestTest(unittest.TestCase):
    def setUp(self):
        self.manifest = module.prepare()
        self.receipts = [dict(paperId=r['paperId'], kind=r['kind'], sha256=r['sha256'],
                              fileID='cloud://test-env.bucket/' + r['cloudPath']) for r in self.manifest]

    def test_uniocc_pair_and_valid_receipts(self):
        self.assertEqual(len(self.manifest), 2)
        self.assertEqual(set(module.import_receipts('test-env', self.receipts, self.manifest)['p53']), {'pdf', 'translation'})

    def test_reject_incomplete_cross_environment_wrong_path_hash_and_duplicates(self):
        with self.assertRaises(ValueError):
            module.import_receipts('test-env', self.receipts[:1], self.manifest)
        for field, value in [('fileID', 'cloud://other.bucket/a.pdf'), ('fileID', 'cloud://test-env.bucket/wrong.pdf'), ('sha256', 'bad'), ('paperId', 'unknown')]:
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                module.import_receipts('test-env', [{**self.receipts[0], field: value}, self.receipts[1]], self.manifest)
        with self.assertRaises(ValueError):
            module.import_receipts('test-env', self.receipts + self.receipts, self.manifest)

    def test_reject_empty_bucket_and_partial_replacement(self):
        broken = [{**r, 'fileID': r['fileID'].replace('.bucket/', './')} for r in self.receipts]
        with self.assertRaises(ValueError):
            module.import_receipts('test-env', broken, self.manifest)
        with self.assertRaises(ValueError):
            module.import_receipts('test-env', self.receipts, self.manifest, existing={'p26': {'pdf': 'old', 'translation': 'old'}})


if __name__ == '__main__':
    unittest.main()
