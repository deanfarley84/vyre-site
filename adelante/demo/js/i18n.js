const D = {
  en: {
    signIn: 'Sign in', email: 'Email', password: 'Password', signOut: 'Sign out', demo: 'Demo', live: 'Live',
    demoNote: 'Demo: agents draft and simulate. Nothing is sent.', liveNote: 'Live: approved actions go out through your connectors.',
    owner: 'Owner', manager: 'Manager', staff: 'Staff', business: 'Business', myWork: 'My work',
    gOverview: 'Management overview', gSales: 'Sales', gOperations: 'Operations', gFinance: 'Finance', gHR: 'HR', gOnboarding: 'Onboarding', gModules: 'Additional agents and modules', gWorkspace: 'My workspace',
    today: 'Today', escalations: 'Escalations', team: 'Team and staff access', approvals: 'Approvals', impact: 'Impact', modules: 'Modules and pricing', audit: 'Audit trail', brain: 'Brain', askHr: 'Ask HR', brainmap: 'Brain map', settings: 'Settings and connections',
    start: 'Get set up', outlook: 'Forecast and strategy', sales: 'Sales reports', finance: 'Money, costs and stock', systems: 'Systems 3D', savings: 'Savings 3D', office: 'Office 3D', reports: 'Agent reports', myDay: 'My day', inbox: 'Inbox', tasks: 'Tasks', ask: 'Ask an agent', myApprovals: 'My approvals',
    cmd: 'Ask anything, or tell an agent what to do…', go: 'Go', speak: 'Speak', listening: 'Listening…',
    loading: 'Loading…', save: 'Save', cancel: 'Cancel', send: 'Send', approve: 'Approve', decline: 'Decline', edit: 'Edit', flag: 'Flag to my manager', done: 'Done', markDone: 'Mark done', resolve: 'Resolve', delegate: 'Delegate to Ada',
    aiBadge: 'AI agent', none: 'Nothing here right now.', search: 'Search', export: 'Export CSV', verify: 'Verify chain'
  },
  es: {
    signIn: 'Entrar', email: 'Correo', password: 'Contraseña', signOut: 'Salir', demo: 'Demo', live: 'En vivo',
    demoNote: 'Demo: los agentes redactan y simulan. No se envía nada.', liveNote: 'En vivo: las acciones aprobadas salen por tus conexiones.',
    owner: 'Dirección', manager: 'Responsable', staff: 'Equipo', business: 'Negocio', myWork: 'Mi trabajo',
    gOverview: 'Visión de dirección', gSales: 'Ventas', gOperations: 'Operaciones', gFinance: 'Finanzas', gHR: 'RR. HH.', gOnboarding: 'Puesta en marcha', gModules: 'Agentes y módulos adicionales', gWorkspace: 'Mi espacio',
    today: 'Hoy', escalations: 'Alertas', team: 'Equipo y accesos', approvals: 'Aprobaciones', impact: 'Impacto', modules: 'Módulos y precios', audit: 'Registro de auditoría', brain: 'Cerebro', askHr: 'Pregunta a RR. HH.', brainmap: 'Mapa del cerebro', settings: 'Ajustes y conexiones',
    start: 'Puesta en marcha', outlook: 'Previsión y estrategia', sales: 'Informes de ventas', finance: 'Dinero, costes y existencias', systems: 'Sistemas 3D', savings: 'Ahorro 3D', office: 'Oficina 3D', reports: 'Informes de agentes', myDay: 'Mi día', inbox: 'Bandeja', tasks: 'Tareas', ask: 'Pregunta a un agente', myApprovals: 'Mis aprobaciones',
    cmd: 'Pregunta lo que quieras o dile a un agente qué hacer…', go: 'Ir', speak: 'Hablar', listening: 'Escuchando…',
    loading: 'Cargando…', save: 'Guardar', cancel: 'Cancelar', send: 'Enviar', approve: 'Aprobar', decline: 'Rechazar', edit: 'Editar', flag: 'Avisar a mi responsable', done: 'Hecho', markDone: 'Marcar hecho', resolve: 'Resolver', delegate: 'Delegar en Ada',
    aiBadge: 'Agente de IA', none: 'No hay nada ahora mismo.', search: 'Buscar', export: 'Exportar CSV', verify: 'Verificar cadena'
  }
};

export const i18n = {
  lang: localStorage.getItem('lang') || 'en',
  set(l) { this.lang = l; try { localStorage.setItem('lang', l); } catch {} document.documentElement.lang = l; },
  // post: set by agents.js after sign-in, so every agent named in the interface also shows their job role.
  post: null,
  t(k) { const v = (D[this.lang] && D[this.lang][k]) || D.en[k] || k; return this.post ? this.post(v) : v; },
  L(en, es) { const v = this.lang === 'es' ? es : en; return this.post ? this.post(v) : v; },
  Lraw(en, es) { return this.lang === 'es' ? es : en; },
  eur(n) { const v = Math.round(Number(n) || 0); return this.lang === 'es' ? v.toLocaleString('es-ES') + ' €' : '€' + v.toLocaleString('en-GB'); },
  dec(n, d = 1) { const s = (Number(n) || 0).toFixed(d); return this.lang === 'es' ? s.replace('.', ',') : s; },
  hm(min) { const m = Math.round(Number(min) || 0); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; },
  date(d) { return new Date(d).toLocaleString(this.lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
};
