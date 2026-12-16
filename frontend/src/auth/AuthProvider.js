import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";
import {homeFor} from './projectDuties';
import { authService } from '../services/authService';
import { backendClient,setInMemoryToken } from '../services/api';
import {routeNavigate} from '../navigation';
export function buildAuth(){
    const goToLogin=routeNavigate();
    const [user, setUser] = localSignal(null);
    const [permissions, setPermissions] = localSignal([]);
    const [isLoading, setIsLoading] = localSignal(true);
    const [access,setAccess]=localSignal(null);
    const [version,reload]=localSignal(0);
    const [selection,select]=localSignal(null);
    const allowed=!!user&&permissions.length>0&&!permissions.includes('SITE_WORKSPACE')&&
        !(permissions.length===1&&permissions[0]==='VIEW_AUDIT_TRAIL');
    const current=allowed&&access?.owner===user&&access?.permissions===permissions?access:null;
    const grants=current?.grants||[];
    const activeGrant=grants.find(g=>selection?.owner===user&&g.grantId===selection.id)||grants[0];
    observe(()=>{
        if(!allowed){setAccess(null);select(null);return}
        let live=true;
        const refresh=()=>reload(n=>n+1);
        backendClient.get('/v1/packages/access',{timeout:10000}).then(({data})=>{
            if(!Array.isArray(data.data))throw Error();
            if(live)setAccess({owner:user,permissions,grants:data.data});
        }).catch(()=>{if(live)setAccess({owner:user,permissions,error:true,grants:[]})});
        window.addEventListener('focus',refresh);
        return ()=>{live=false;window.removeEventListener('focus',refresh)};
    },[user,permissions,version,allowed]);
    const restoreSession = stable(async () => {
        try {
            const authData = await authService.refresh();
            setUser(authData.user);
            setPermissions(authData.permissions || []);
            return true;
        }
        catch {
            setUser(null);setPermissions([]);setInMemoryToken(null);return false;
        }
        finally {
            setIsLoading(false);
        }
    }, []);
    observe(() => {
        restoreSession();
        const handleSessionExpired = () => {
            setUser(null);
            setPermissions([]);
            setInMemoryToken(null);
        };
        const changed = e=>{setUser(e.detail.user);setPermissions(e.detail.permissions||[]);};
        const lost=()=>{setPermissions([]);goToLogin('/profile',{replace:true});};
        window.addEventListener('auth:delegation-ended',lost);
        window.addEventListener('auth:updated',changed);
        window.addEventListener('auth:session-expired', handleSessionExpired);
        return () => {
            window.removeEventListener('auth:session-expired', handleSessionExpired);
            window.removeEventListener('auth:updated',changed);
            window.removeEventListener('auth:delegation-ended',lost);
        };
    }, [restoreSession]);
    const login = async (credentials) => {
        setIsLoading(true);
        try {
            const authData = await authService.login(credentials);
            setUser(authData.user);
            setPermissions(authData.permissions);
            return {...authData.user,permissions:authData.permissions};
        }
        finally {
            setIsLoading(false);
        }
    };
    const logout = async () => {
        setIsLoading(true);
        try {
            await authService.logout();
        }
        catch {
            // offline logout
        }
        finally {
            setUser(null);
            setPermissions([]);
            setInMemoryToken(null);
            setIsLoading(false);
            await goToLogin("/login", {replace:true});
        }
    };
    const updateUser=stable((row)=>setUser(row),[]);
    const switchRole=async(role,name,email)=>{
        await logout();
        await goToLogin('/login',{replace:true,state:{email}});
    };
    const hasPermission = stable((permission) => {
        return permissions.includes(permission);
    }, [permissions, user?.role]);
    return {
        user,
        permissions,
        home:homeFor(user?.role,permissions),grants,activeGrant,selectGrant:id=>select({owner:user,id}),
        accessLoading:allowed&&!current, accessError:current?.error,refreshAccess:()=>reload(n=>n+1),
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshSession: restoreSession,
        hasPermission,
        updateUser,
        switchRole,
    };
}
