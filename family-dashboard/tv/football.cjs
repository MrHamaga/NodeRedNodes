'use strict';
const assert=require('node:assert/strict');
// Only project fields displayed by the TV. No rosters, contacts, calendar or file paths.
function summary(d){
 const text=v=>typeof v==='string'?v.trim().slice(0,90):'';
 const day=v=>{assert(/^\d{4}-\d\d-\d\d$/.test(v));return v};
 const number=v=>{assert(Number.isInteger(v));return v};
 const next=d.PersonalUpcomingMatches.map(m=>({
  day:day(m.Dato),home:text(m.HomeTeam),away:text(m.AwayTeam),time:text(m.Kickoff),
  level:text(m.Level),place:text(m.Venue),role:text(m.Rolle)
 })).sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time));
 const results=d.LatestMatches.slice(0,4).map(m=>({
  day:day(m.Dato),home:text(m.Hjemme),away:text(m.Ude),score:text(m.Result?.Display),
  km:Number.isFinite(m.DistanceKm)?m.DistanceKm:null
 }));
 const leagues=d.Standings.competitions.map(c=>({name:text(c.name),teams:c.teams.map(t=>({
  rank:number(t.position),team:text(t.name),played:number(t.played),diff:number(t.goalDifference),points:number(t.points)
 })).sort((a,b)=>a.rank-b.rank)}));
 return {day:day(d.GeneratedAt.slice(0,10)),next,results,leagues}
}
module.exports=summary;
