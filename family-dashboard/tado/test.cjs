'use strict';
const assert=require('node:assert/strict');
const {thermostats,readings}=require('./reader.cjs');
const type=s=>s.padStart(8,'0')+'-0000-1000-8000-0026bb765291';
const list=thermostats([1,2].map(aid=>({aid,services:[
 {type:type('3e'),characteristics:[{iid:2,type:type('30'),value:'VA123456789'+aid},{iid:1,type:type('11')}]},
 {type:type('4a'),characteristics:['11','10','35','f','33','23'].map((t,iid)=>({iid,type:type(t)}))}
]})));
assert.deepEqual(list[0].fields,{temperature:'1.0',humidity:'1.1',target:'1.2',state:'1.3',mode:'1.4'});
assert.deepEqual(readings(list,[
 {aid:1,iid:0,value:0},{aid:1,iid:1,value:47},{aid:1,iid:2,value:19.5},
 {aid:1,iid:3,value:1,status:0},{aid:1,iid:4,value:1},{aid:1,iid:5,value:123},
 {aid:2,iid:0,value:0,status:-70402},{aid:2,iid:1,value:null},{aid:2,iid:3,value:0}
]),[{label:'7891',temperature:0,humidity:47,target:19.5,state:1,mode:1},{label:'7892',state:0}]);
console.log('PASS tado° field mapping and unavailable values');
