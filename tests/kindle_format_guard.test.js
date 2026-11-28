'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {matchMobiRecord}=require('../kindle_sqlite');
test('different ASIN never falls back to fuzzy title prefix match',()=>{
 assert.equal(matchMobiRecord({asin:'FIRST-ID',title:'Jin_Gang_Jing_Bai_Hua_Jiang_Zuo'},{asin:'SECOND-ID',guid:'Jin_Gang_Jing_Bai_Hua_Jiang_Zuo:01B1'}),false);
 assert.equal(matchMobiRecord({asin:'FIRST-ID',title:'Anything'},{asin:'first-id',guid:'Other'}),true);
});
