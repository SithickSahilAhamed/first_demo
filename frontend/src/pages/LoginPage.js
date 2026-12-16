import {LanguagePicker} from '../i18n/LanguagePicker';
import {signInDestination} from '../auth/projectDuties';
import {element as h, localSignal, observe, reference, authState, themeState} from '../view';
import {routeNavigate, routeLocation} from '../navigation';
import {Lock, Mail, Eye, EyeOff, ArrowRight, AlertCircle, Sun, Moon, Monitor, HelpCircle, User, ChevronDown} from '../icons';
import {BrandLogo} from '../components/common/BrandLogo';

const themes = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]];
const icon = (Icon, size = 19) => h(Icon, {size, 'aria-hidden':'true', 'stroke-width':1.8});

export const LoginPage = () => {
    const { login, isLoading } = authState();
    const { preference, setTheme } = themeState();
    const navigate = routeNavigate();
    const location = routeLocation();
    const [email, setEmail] = localSignal(location.state?.email||'');
    const [password, setPassword] = localSignal('');
    const [showPassword, setShowPassword] = localSignal(false);
    const [loading, setLoading] = localSignal(false);
    const [errorMessage, setErrorMessage] = localSignal(null);
    const [recoveryNotice, setRecoveryNotice] = localSignal(false);
    const [help, setHelp] = localSignal(false);
    const [setup, setSetup] = localSignal('checking');
    const [accounts, setAccounts] = localSignal([]);
    const [roles, setRoles] = localSignal([]);
    const [role, setRole] = localSignal('');
    const [filling, setFilling] = localSignal(false);
    const [person, setPerson] = localSignal('');
    const request = reference(null);
    const busy = reference(false);

    observe(()=>{document.title='Sign in · InfraPulse'},[]);
    // Never keep demo credentials in storage or reuse one after a manual edit.
    const resetRole = () => {
        request.current?.abort();
        request.current = null;
        setFilling(false);
        setRole('');
        setPerson('');
    };
    const chooseRole = async (alias, expectedEmail) => {
        resetRole();
        setRole(alias);
        setEmail('');
        setPassword('');
        setShowPassword(false);
        setErrorMessage(null);
        setRecoveryNotice(false);
        if (!alias) return;
        const pending = new AbortController();
        request.current = pending;
        setFilling(true);
        try {
            const response = await fetch('/api/auth/demo-credentials/'+encodeURIComponent(alias), {
                method:'POST', headers:{'X-InfraPulse-Demo':'select'}, cache:'no-store',
                signal:AbortSignal.any([pending.signal, AbortSignal.timeout(10000)])
            });
            if (!response.ok) throw new Error();
            const result = (await response.json()).data;
            if (request.current !== pending) return;
            if (!result?.password || (expectedEmail && result.email!==expectedEmail)) throw new Error();
            setEmail(result.email);
            setPassword(result.password);
            setPerson(result.fullName);
            if(expectedEmail)requestAnimationFrame(()=>document.querySelector('.login-submit:enabled')?.focus({preventScroll:false}));
        } catch {
            if (request.current === pending) {
                setRole('');
                setErrorMessage('This demo account is unavailable. Select a role again or sign in manually.');
            }
        } finally {
            if (request.current === pending) {
                request.current = null;
                setFilling(false);
            }
        }
    };
    const check = async () => {
        resetRole();
        setRoles([]);
        setAccounts([]);
        setSetup('checking');
        setPassword('');
        setShowPassword(false);
        setErrorMessage(null);
        try {
            const response = await fetch('/api/health/setup', {cache:'no-store', signal:AbortSignal.timeout(5000)});
            const info = await response.json();
            if (response.ok && info.qa === true && Array.isArray(info.demoAccounts)) {
                setAccounts(info.demoAccounts.filter(a=>typeof a?.title==='string' && typeof a.alias==='string' && typeof a.email==='string' &&
                    a.email.endsWith('@example.invalid')));
            }
            if (response.ok && info.qa && Array.isArray(info.demoRoles)) setRoles(info.demoRoles);
            setSetup(response.ok && info.code === 'READY' ? (info.qa === true ? 'QA' : 'ready') :
                info.code === 'SETUP_REQUIRED' ? 'setup' : 'offline');
        } catch { setSetup('offline'); }
    };
    observe(() => { void check(); return resetRole; }, []);
    const ready = !isLoading && (setup === 'ready' || setup === 'QA');
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (busy.current || filling || !ready) return;
        setErrorMessage(null);
        if (!email.trim() || !password) {
            setErrorMessage('Please provide both your registered email and password.');
            return;
        }
        busy.current = true;
        setLoading(true);
        try {
            const authenticatedUser = await login({ email:email.trim(), password });
            const destination=signInDestination(authenticatedUser.role,authenticatedUser.permissions,location.state?.from);
            navigate(destination, { replace: true });
        }
        catch (err) {
            if ([400,401].includes(err.response?.status)) setErrorMessage(role?'Select the demo role again to get a new password.':'Invalid email or password.');
            else setSetup('offline');
        }
        finally {
            setPassword('');
            setShowPassword(false);
            resetRole();
            busy.current = false;
            setLoading(false);
        }
    };
    const directoryTitle=accounts.length<=4?'Choose your role':'Demo accounts';
    const unavailable = setup === 'offline' || setup === 'setup';
    const themeControls = h('div', {className:'login-theme', role:'group', 'aria-label':'Appearance'},
        themes.map(([mode, label, Icon]) => h('button', {
            key:mode, type:'button', title:label+' theme', 'aria-label':label+' theme',
            'aria-pressed':preference === mode, onClick:()=>setTheme(mode)
        }, icon(Icon,17))));
    const environment = setup === 'QA' && h('span', {className:'login-env'}, 'QA environment');

    return h('main', {className:'ip-login'},
        h('section', {className:'login-scene', 'aria-label':'InfraPulse'},
            h('img', {src:'/harbour.svg', alt:'', fetchpriority:'high'}),
            h('div', {className:'login-brand'},
                h(BrandLogo, {showText:false, theme:'dark', size:'md'}), 'InfraPulse'),
            h('div', {className:'login-message'},
                h('p', null, 'Infrastructure operations'),
                h('strong', null, 'Public works,',h('br'), 'connected.'))),
        h('section', {className:'login-panel','aria-labelledby':'login-heading'},
            h('header', null,
                h('div', null, environment),
                h(LanguagePicker,{}),themeControls),
            h('div', {className:'login-content'},
                h('h1', {id:'login-heading'}, 'Welcome back'),
                h('p', {className:'login-intro'}, 'Sign in to your InfraPulse workspace.'),
                !ready && !loading && h('div', {role:'status',className:'login-notice'},
                    h('span', null, isLoading || setup === 'checking' ? 'Checking sign-in availability...' :
                        setup === 'setup' ? 'Sign-in unavailable. Ask your operator to check database setup.' :
                        'Sign-in service unavailable. Check your connection or ask your operator to start the API.'),
                    unavailable && !isLoading && h('button', {type:'button',onClick:check}, 'Retry')),
                errorMessage && h('div',{role:'alert', className:'login-notice login-error'},
                    icon(AlertCircle), h('span',null,errorMessage)),
                h('form', {onSubmit:handleSubmit,'aria-busy':loading},
                    h('div', {className:'login-field'},
                        h('label', {htmlFor:'email'}, 'Email address'),
                        h('div', {className:'login-control'},
                            icon(Mail),
                            h('input', {id:'email', name:'email', type:'email', required:true,
                                autoComplete:'username', spellCheck:false, enterKeyHint:'next',
                                value:email, readOnly:filling, onChange:e=>{
                                    if(role){resetRole();setPassword('')}
                                    setEmail(e.target.value);
                                }, placeholder:'name@organisation.org'}))),
                    h('div', {className:'login-field'},
                        h('div', {className:'login-labels'},
                            h('label', {htmlFor:'password'}, 'Password'),
                            h('button', {type:'button', 'aria-expanded':recoveryNotice, 'aria-controls':'recovery-help',
                                onClick:()=>setRecoveryNotice(!recoveryNotice)}, 'Forgot password?')),
                        h('div', {className:'login-control'},
                            icon(Lock),
                            h('input', {id:'password', name:'password', type:showPassword?'text':'password',
                                required:true, autoComplete:role?'off':'current-password', enterKeyHint:'done',
                                value:password, readOnly:filling, onChange:e=>{
                                    if(role)resetRole();
                                    setPassword(e.target.value);
                                }, placeholder:'Enter your password'}),
                            h('button', {type:'button', className:'login-eye', 'aria-label':showPassword?'Hide password':'Show password',
                                onClick:()=>setShowPassword(!showPassword)}, icon(showPassword?EyeOff:Eye))),
                        recoveryNotice && h('div', {id:'recovery-help',className:'login-notice',role:'status'},
                            'Contact your platform administrator to reset your password.',
                            h('button',{type:'button',onClick:()=>setRecoveryNotice(false)},'Dismiss'))),
                    h('button', {type:'submit', className:'login-submit', disabled:loading || filling || !ready},
                        loading?'Signing in…':filling?'Filling sign-in details…':'Sign in', !loading && !filling && icon(ArrowRight,20))),
                setup === 'QA' && accounts.length > 0 && h('section', {className:'login-directory','aria-label':directoryTitle},
                    h('h2', null, directoryTitle,accounts.length>4&&h('span',{},accounts.length)),
                    h('p',{'aria-live':'polite'},filling?'Filling sign-in details…':
                        role&&password?'Ready to sign in. Your one-time password is valid for 5 minutes.':'Choose a role to fill in both fields.'),

                    h('div', {className:'login-accounts'},
                        accounts.map(account=>h('button', {
                            type:'button', key:account.email, disabled:loading || filling || !ready,
                            'aria-pressed':role===account.alias,
                            onClick:()=>chooseRole(account.alias,account.email)
                        }, h('span', null, account.title), h('span', null, account.email))))),
                setup === 'QA' && !accounts.length && roles.length > 0 && h('div', {className:'login-demo'},
                    h('label', {htmlFor:'demo-role'}, 'Demo role'),
                    h('div', {className:'login-control'},
                        icon(User),
                        h('select', {id:'demo-role', value:role, 'aria-describedby':'demo-hint',
                            disabled:loading || isLoading, onChange:e=>chooseRole(e.target.value)},
                            h('option', {value:''}, 'Select a role'),
                            roles.map(({alias,title})=>h('option',{key:alias,value:alias},title))),
                        icon(ChevronDown,18)),
                    h('p', {id:'demo-hint','aria-live':'polite'},
                        filling?'Filling sign-in details…':person?person+' · One-time password valid for 5 minutes.':
                        'Choose a role to fill in both sign-in fields.'))),
            h('footer', null,
                h('nav',{'aria-label':'Public services'},h('a',{href:'/tenders'},'Find tenders'),h('a',{href:'/community'},'Community notices')),
                help && h('p', {id:'login-help',role:'status'},
                    'Ask your department or contractor administrator to set up your account and grant access to your projects.'),
                h('button', {type:'button','aria-expanded':help,'aria-controls':'login-help',onClick:()=>setHelp(!help)},
                    icon(HelpCircle,17),help?'Close help':'Need help signing in?'))));
};
