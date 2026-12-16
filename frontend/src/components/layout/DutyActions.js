import {element as h,authState} from '../../view';
import {Link} from '../../navigation';
import {ArrowRight} from '../../icons';
import {duties,dutyFor,projectLink,grantFor} from '../../auth/projectDuties';

export function DutyActions(){
    const {activeGrant:g,user}=authState();
    const info=duties[dutyFor(g,user?.role)];
    if(!g||!info)return null;
    return h('nav',{className:'ip-duty','aria-label':'Project shortcuts'},
        h('strong',{},g.projectName),
        h(Link,{className:'ip-action',to:'/my-tasks'},'My tasks'),
        info.slice(3,5).map(([id,label])=>h(Link,{className:'ip-action',key:id,to:projectLink(id,g)},label,h(ArrowRight,{size:15}))));
}
export function RegisterLink({id,label,projectId}){
    const g=grantFor(authState(),id,projectId);
    return g&&h(Link,{className:'ip-action',to:projectLink(id,g)},label);
}
