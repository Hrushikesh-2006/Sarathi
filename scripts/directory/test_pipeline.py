import unittest
from collections import defaultdict
from shapely.geometry import box
from shapely.prepared import prep
from prepare import process,phone,email,website,coordinates,classify,point
from import_mongo import validate
class PipelineTests(unittest.TestCase):
    def setUp(self): self.bound=prep(box(68,6,98,38))
    def test_validation(self):
        self.assertIsNone(coordinates(0,0,self.bound,'reported'))
        self.assertIsNone(coordinates(float('nan'),17,self.bound,'reported'))
        self.assertIsNone(coordinates(17,78,self.bound,'reported'))
        self.assertIsNotNone(coordinates(78,17,self.bound,'reported'))
    def test_categories(self):
        self.assertEqual(classify({'amenity':'police'}),'police_station')
        self.assertEqual(classify({'healthcare':'blood_bank'}),'blood_bank')
        self.assertIsNone(classify({'amenity':'pharmacy'}))
    def test_contact_privacy(self):
        self.assertEqual(phone('9876543210'),'')
        self.assertEqual(phone('040 12345678'),'04012345678')
        self.assertEqual(email('person@example.org'),'')
        self.assertEqual(email('info@example.org'),'info@example.org')
        self.assertEqual(website('javascript:foo'),'')
    def test_area(self):
        p=point({'type':'Polygon','coordinates':[[[78,17],[79,17],[79,18],[78,18],[78,17]]]})
        self.assertEqual(p[2],'representative_point_not_entrance')
    def test_dedupe_and_provenance(self):
        r=dict(id='node/1',kind='hospital',name='Synthetic test facility',coords=(78,17,'mapped_point'))
        records={}; aliases={}; digest='a'*64
        count=process([r,dict(r,id='way/2'),dict(r,id='node/3',coords=(0,0,'mapped_point'))], 'hot',self.bound,digest,records,aliases)
        self.assertEqual(count['accepted_new'],1); self.assertEqual(count['duplicates'],1); self.assertEqual(count['invalid_or_outside_coordinates'],1)
        row=next(iter(records.values())); self.assertEqual(len(row['provenance']),2);self.assertEqual(row['availability'],'unknown')
        validate(row,'ODbL-1.0')
        with self.assertRaises(ValueError): validate(dict(row,availability='available'),'ODbL-1.0')
if __name__=='__main__':unittest.main()
