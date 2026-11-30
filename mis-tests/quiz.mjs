export function validChoice(value,q) {
 const validIndex=i=>Number.isInteger(i)&&i>=0&&i<q.options.length;
 if(q.kind!=='multiple'&&q.kind!=='order')return validIndex(value);
 return Array.isArray(value)&&value.length>0&&value.every(validIndex)&&new Set(value).size===value.length&&(q.kind!=='order'||value.length===q.options.length);
}
export function matches(value,q) {
 if(!Array.isArray(q.correct))return value===q.correct;
 if(!Array.isArray(value)||value.length!==q.correct.length)return false;
 return q.kind==='order'?q.correct.every((v,i)=>value[i]===v):q.correct.every(v=>value.includes(v));
}
export function visibleQuestion(q,reveal){
 if(reveal)return q;
 const {correct,explanation,sources,...publicFields}=q;
 return publicFields;
}
export function gradeAttempt(questions,answers){
 return questions.filter((q,i)=>matches(answers[i],q)).length;
}
