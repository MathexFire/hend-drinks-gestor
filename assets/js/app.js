/* HEND DRINKS — FRONTEND ENTRYPOINT
 * Loaded after Supabase JS, Chart.js and JSZip in index.html.
 * Global classic-script functions are retained for legacy inline handlers.
 * Major sections: state/helpers, auth, navigation, data, reports,
 * sales/POS, inventory, finance, team, modals, Camaleo and voice.
 */

    // CREDENCIAIS SUPABASE
    const SUPABASE_URL = 'https://agqemurpwgmdvqciuifm.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_eguuaPeP48oeL4MwYce9AA_nUFxW9ww';
    const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    db.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setTimeout(() => {
          abrirModalMinhaSenha();
          const current = document.getElementById('my-pwd-atual');
          if (current) { current.value = ''; current.placeholder = 'Deixe em branco ao usar o link de recuperação'; }
        }, 0);
      }
    });

    // ESTADO GLOBAL DA APLICAÇÃO
    let usuarioAtual = null;
    let produtos = [];
    let carrinho = [];
    let vendas = [];
    let despesasExtras = [];
    let usuariosList = [];
    let categoriaFiltroVendas = 'Todos';
    let vendaSessaoAtiva = false;
    let chartInstance = null;
    let fotoProdutoAtual = null;
    let solicitacoesExclusao = [];

    const EMAIL_ADMIN_ME = 'mathex.fire.0@gmail.com';

    // Escape de conteúdo vindo do banco antes de inseri-lo em templates HTML.
    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>\"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;'
      }[ch]));
    }
    function numeroFinanceiro(valor) {
      if (valor === null || valor === undefined || valor === '') return 0;
      if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
      let texto = String(valor).trim().replace(/R\$/gi, '').replace(/\s/g, '');
      if (!texto) return 0;
      if (texto.includes(',') && texto.includes('.')) texto = texto.replace(/\./g, '').replace(',', '.');
      else if (texto.includes(',')) texto = texto.replace(',', '.');
      const n = Number(texto);
      return Number.isFinite(n) ? n : 0;
    }
    const centavos = valor => Math.round(numeroFinanceiro(valor) * 100);
    const moeda = valor => (numeroFinanceiro(valor) / 1).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    function itensDaVenda(venda) {
      if (Array.isArray(venda?.itens)) return venda.itens;
      if (typeof venda?.itens === 'string') {
        try { const parsed = JSON.parse(venda.itens); return Array.isArray(parsed) ? parsed : []; }
        catch (_) { return []; }
      }
      return [];
    }
    function calcularResumoFinanceiro() {
      const registrosInvalidos = [];
      const vendasValidas = [];
      let faturamentoCentavos = 0;
      let cmvCentavos = 0;
      let comissoesCentavos = 0;
      let vendasSemCustoCompleto = 0;

      (Array.isArray(vendas) ? vendas : []).forEach((venda, index) => {
        const totalOriginal = venda?.total;
        const total = numeroFinanceiro(totalOriginal);
        if (total <= 0) {
          registrosInvalidos.push({ tipo: 'venda', id: venda?.id || index, valor: totalOriginal });
          return;
        }
        vendasValidas.push(venda);
        faturamentoCentavos += centavos(total);

        const itens = itensDaVenda(venda);
        let custoVendaCompleto = itens.length > 0;
        itens.forEach(item => {
          const quantidade = numeroFinanceiro(item?.quantidade);
          const custoInformado = item?.custo !== null && item?.custo !== undefined && item?.custo !== '';
          const custo = numeroFinanceiro(item?.custo);
          if (!custoInformado || custo < 0 || quantidade <= 0) {
            custoVendaCompleto = false;
            return;
          }
          cmvCentavos += centavos(custo * quantidade);
        });
        if (!custoVendaCompleto) vendasSemCustoCompleto++;

        const comissaoSalva = venda?.comissao_total;
        if (comissaoSalva !== null && comissaoSalva !== undefined && comissaoSalva !== '') {
          const comissao = numeroFinanceiro(comissaoSalva);
          if (comissao >= 0) comissoesCentavos += centavos(comissao);
          else registrosInvalidos.push({ tipo: 'comissao', id: venda?.id || index, valor: comissaoSalva });
        } else {
          const comissaoItens = itens.reduce((soma, item) => {
            const valor = numeroFinanceiro(item?.comissao);
            const quantidade = numeroFinanceiro(item?.quantidade);
            return soma + (valor >= 0 && quantidade > 0 ? centavos(valor * quantidade) : 0);
          }, 0);
          comissoesCentavos += comissaoItens;
        }
      });

      let despesasCentavos = 0;
      let entradasCentavos = 0;
      (Array.isArray(despesasExtras) ? despesasExtras : []).forEach((lancamento, index) => {
        const valorOriginal = lancamento?.valor;
        const valor = Math.abs(numeroFinanceiro(valorOriginal));
        if (!valor || !['saida', 'entrada'].includes(lancamento?.tipo)) {
          if (valorOriginal !== null && valorOriginal !== undefined && valorOriginal !== '') {
            registrosInvalidos.push({ tipo: 'lançamento', id: lancamento?.id || index, valor: valorOriginal });
          }
          return;
        }
        if (lancamento.tipo === 'saida') despesasCentavos += centavos(valor);
        else entradasCentavos += centavos(valor);
      });

      const lucroCentavos = faturamentoCentavos - cmvCentavos - comissoesCentavos - despesasCentavos;
      return {
        vendasValidas,
        quantidadeVendas: vendasValidas.length,
        faturamento: faturamentoCentavos / 100,
        cmv: cmvCentavos / 100,
        comissoes: comissoesCentavos / 100,
        despesas: despesasCentavos / 100,
        entradas: entradasCentavos / 100,
        lucro: lucroCentavos / 100,
        ticketMedio: vendasValidas.length ? (faturamentoCentavos / vendasValidas.length) / 100 : 0,
        margem: faturamentoCentavos > 0 ? (lucroCentavos / faturamentoCentavos) * 100 : 0,
        vendasSemCustoCompleto,
        registrosInvalidos
      };
    }
    function exigirAdmin() {
      if (!usuarioAtual || usuarioAtual.cargo !== 'ADM') {
        alert('Acesso restrito apenas para Administradores.');
        return false;
      }
      return true;
    }
    const getEl = id => document.getElementById(id);
    const safeNumber = value => Number.isFinite(Number(value)) ? Number(value) : 0;
    // Meta mensal: a base do estoque fica congelada durante o mês.
    // Vendas não reduzem essa base; somente novas entradas somam ao investimento considerado.
    const CHAVE_META_ESTOQUE = 'hend_stock_goal_history_v2';
    function valorAtualEstoque() {
      return produtos.reduce((total, produto) => total + Math.max(0, safeNumber(produto.custo)) * Math.max(0, safeNumber(produto.estoque)), 0);
    }
    function chaveMesMeta(data = new Date()) {
      return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
    }
    function lerHistoricoMeta() {
      try { return JSON.parse(localStorage.getItem(CHAVE_META_ESTOQUE) || '{}') || {}; }
      catch (_) { return {}; }
    }
    function salvarHistoricoMeta(historico) {
      try { localStorage.setItem(CHAVE_META_ESTOQUE, JSON.stringify(historico)); } catch (_) {}
    }
    function obterRegistroMetaMes() {
      const historico = lerHistoricoMeta();
      const mesAtual = chaveMesMeta();
      let registro = historico[mesAtual];
      if (!registro || !Number.isFinite(Number(registro.baseEstoque))) {
        // Ao virar o mês, carrega o investimento considerado no mês anterior.
        // Assim, vendas e baixas de estoque não apagam o acumulado histórico.
        const mesesAnteriores = Object.keys(historico)
          .filter(mes => /^\d{4}-\d{2}$/.test(mes) && mes < mesAtual)
          .sort();
        const ultimoMes = mesesAnteriores[mesesAnteriores.length - 1];
        const registroAnterior = ultimoMes ? historico[ultimoMes] : null;
        const baseAnterior = Number(registroAnterior?.baseEstoque);
        const entradasAnteriores = Number(registroAnterior?.entradasEstoque);
        const baseAcumulada = registroAnterior && Number.isFinite(baseAnterior)
          ? Math.max(0, baseAnterior) + (Number.isFinite(entradasAnteriores) ? Math.max(0, entradasAnteriores) : 0)
          : valorAtualEstoque();
        registro = { baseEstoque: baseAcumulada, entradasEstoque: 0, iniciadoEm: new Date().toISOString() };
        historico[mesAtual] = registro;
        salvarHistoricoMeta(historico);
      }
      registro.baseEstoque = Math.max(0, numeroFinanceiro(registro.baseEstoque));
      registro.entradasEstoque = Math.max(0, numeroFinanceiro(registro.entradasEstoque));
      return { historico, mesAtual, registro };
    }
    function registrarEntradaMetaEstoque(valor) {
      const entrada = Math.max(0, numeroFinanceiro(valor));
      if (entrada <= 0) return;
      const { historico, mesAtual, registro } = obterRegistroMetaMes();
      registro.entradasEstoque = Math.round((registro.entradasEstoque + entrada) * 100) / 100;
      historico[mesAtual] = registro;
      salvarHistoricoMeta(historico);
      atualizarMetaEstoque();
    }
    function faturamentoDoMesAtual() {
      const agora = new Date();
      return (Array.isArray(vendas) ? vendas : []).reduce((total, venda) => {
        if (!venda?.created_at) return total;
        const dataVenda = new Date(venda.created_at);
        if (Number.isNaN(dataVenda.getTime()) || chaveMesMeta(dataVenda) !== chaveMesMeta(agora)) return total;
        return total + Math.max(0, numeroFinanceiro(venda.total));
      }, 0);
    }
    function atualizarMetaEstoque() {
      const { registro } = obterRegistroMetaMes();
      const entradas = registro.entradasEstoque;
      const valorConsiderado = registro.baseEstoque + entradas;
      const meta = valorConsiderado + 100;
      const faturamentoMes = faturamentoDoMesAtual();
      const saldoMeta = faturamentoMes - meta;
      const atingiu = saldoMeta >= 0;
      const acimaMeta = saldoMeta > 0;
      const percentual = meta > 0 ? Math.min(100, (faturamentoMes / meta) * 100) : 100;

      if (getEl('stock-goal-target')) getEl('stock-goal-target').textContent = moeda(meta);
      if (getEl('stock-goal-current')) getEl('stock-goal-current').textContent = moeda(valorConsiderado);
      if (getEl('stock-goal-additions')) getEl('stock-goal-additions').textContent = moeda(entradas);
      if (getEl('stock-goal-sales')) getEl('stock-goal-sales').textContent = moeda(faturamentoMes);
      if (getEl('stock-goal-result-label')) getEl('stock-goal-result-label').textContent = acimaMeta ? 'Acima da meta' : atingiu ? 'Meta atingida' : 'Falta para a meta';
      if (getEl('stock-goal-missing')) getEl('stock-goal-missing').textContent = acimaMeta ? `+${moeda(saldoMeta)}` : atingiu ? moeda(0) : moeda(Math.abs(saldoMeta));
      if (getEl('stock-goal-progress-bar')) getEl('stock-goal-progress-bar').style.width = `${percentual}%`;
      if (getEl('stock-goal-caption')) getEl('stock-goal-caption').textContent = acimaMeta
        ? 'Meta ultrapassada! O valor positivo mostra quanto as vendas passaram do objetivo.'
        : atingiu ? 'Meta alcançada! A partir das próximas vendas, o excedente será mostrado em positivo.'
        : `${percentual.toFixed(0)}% alcançados pelo faturamento deste mês. As vendas não diminuem o valor considerado do estoque.`;
    }
    function atualizarIndicadoresInterface() {
      const totalProdutos = produtos.length;
      const unidades = produtos.reduce((s, p) => s + safeNumber(p.estoque), 0);
      const criticos = produtos.filter(p => safeNumber(p.estoque) > 0 && safeNumber(p.estoque) <= 5).length;
      const zerados = produtos.filter(p => safeNumber(p.estoque) <= 0).length;
      const pendentes = usuariosList.filter(u => u.status === 'pendente').length;
      const refs = {
        'overview-products': totalProdutos,
        'overview-units': unidades,
        'overview-alerts': criticos + zerados,
        'overview-pending': pendentes,
        'stock-total-products': totalProdutos,
        'stock-total-units': unidades,
        'stock-critical-count': criticos + zerados
      };
      Object.entries(refs).forEach(([id, value]) => { if (getEl(id)) getEl(id).textContent = value; });
      if (getEl('header-date')) getEl('header-date').textContent = new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'2-digit', month:'long', year:'numeric' });
      if (getEl('welcome-name') && usuarioAtual) getEl('welcome-name').textContent = (usuarioAtual.nome || 'Equipe').split(' ')[0];
      if (getEl('header-initial') && usuarioAtual) getEl('header-initial').textContent = (usuarioAtual.nome || 'H').trim().charAt(0).toUpperCase();
      if (getEl('header-initial-top') && usuarioAtual) getEl('header-initial-top').textContent = (usuarioAtual.nome || 'H').trim().charAt(0).toUpperCase();
      if (getEl('team-count')) getEl('team-count').textContent = usuariosList.filter(u => u.status === 'ativo').length;
    }

    window.onload = async () => {
      carregarTemaSalvo();
      await verificarSessaoUsuario();
    };

    function carregarTemaSalvo() {
      const tema = localStorage.getItem('hend_theme');
      const isLight = (tema === 'light');
      if (isLight) {
        document.body.classList.add('light-mode');
        document.getElementById('theme-status-text').innerText = '☀️ Modo Claro';
      } else {
        document.body.classList.remove('light-mode');
        document.getElementById('theme-status-text').innerText = '🌙 Modo Escuro';
      }
      atualizarLogoPorTema(isLight);
    }

    function alternarTemaVisual() {
      document.body.classList.toggle('light-mode');
      const isLight = document.body.classList.contains('light-mode');
      localStorage.setItem('hend_theme', isLight ? 'light' : 'dark');
      document.getElementById('theme-status-text').innerText = isLight ? '☀️ Modo Claro' : '🌙 Modo Escuro';
      atualizarLogoPorTema(isLight);
    }

    function atualizarLogoPorTema(isLight) {
      // Modo escuro usa 2.png | Modo claro usa 4.png
      const logoFile = isLight ? '4.png' : '2.png';
      aplicarLogoNoSistema(logoFile);
    }

    function aplicarLogoNoSistema(url) {
      if (!url) return;
      
      // 1. Atualizar Logo no Cabeçalho
      const logoSlot = document.getElementById('logo-icon-slot');
      if (logoSlot) {
        logoSlot.innerHTML = `<img src="${url}" class="brand-logo-img" alt="Logo Hend Drinks" onerror="this.outerHTML='<span class=brand-mark aria-hidden=true>H</span>'">`;
      }
      const mobileLogoSlot = document.getElementById('mobile-logo-slot');
      if (mobileLogoSlot) {
        mobileLogoSlot.innerHTML = `<img src="${url}" class="mobile-logo-img" alt="Logo Hend Drinks" onerror="this.outerHTML='<span class=brand-mark>H</span>'">`;
      }

      // 2. Atualizar Logo na Tela de Login/Cadastro
      const authSlot = document.getElementById('auth-logo-slot');
      if (authSlot) {
        authSlot.innerHTML = `<img src="${url}" class="auth-logo-img" alt="Logo Hend Drinks" onerror="this.outerHTML='<span class=auth-brand-mark>H</span>'">`;
      }

      const cashSlot = document.getElementById('cash-main-logo-slot');
      if (cashSlot) cashSlot.innerHTML = `<img src="${url}" class="cash-main-logo" alt="Logo Hend Drinks" onerror="this.parentElement.innerHTML='<span style=font-size:54px>H</span>'">`;
      // 3. Atualizar Ícone do App no Celular (Atalho / PWA)
      atualizarIconesEAtalho(url);
    }

    function atualizarIconesEAtalho(url) {
      if (!url) return;

      // Favicon para navegador e Apple Touch Icon para iOS/Android
      let favicon = document.getElementById('dynamic-favicon');
      let appleIcon = document.getElementById('dynamic-apple-icon');
      if (favicon) favicon.href = url;
      if (appleIcon) appleIcon.href = url;

      // Gerar Web App Manifest dinâmico para atalho na Tela Inicial
      const temaClaro = document.body.classList.contains('light-mode');
      const corTema = temaClaro ? '#f3f6f1' : '#101611';
      const metaTema = document.querySelector('meta[name="theme-color"]');
      if (metaTema) metaTema.content = corTema;
      const manifestObj = {
        name: "Hend Drinks - Gestão",
        short_name: "Hend Drinks",
        start_url: "./",
        display: "standalone",
        background_color: corTema,
        theme_color: corTema,
        icons: [
          { src: url, sizes: "192x192", type: "image/png" },
          { src: url, sizes: "512x512", type: "image/png" }
        ]
      };
      const blob = new Blob([JSON.stringify(manifestObj)], { type: 'application/json' });
      const manifestURL = URL.createObjectURL(blob);
      if (window.hendManifestURL) URL.revokeObjectURL(window.hendManifestURL);
      window.hendManifestURL = manifestURL;

      let manifestLink = document.getElementById('dynamic-manifest');
      if (manifestLink) manifestLink.href = manifestURL;
    }

    // CORREÇÃO CRÍTICA DO BLOQUEIO: Consulta o Banco de Dados em tempo real
    async function verificarSessaoUsuario() {
      camaleoUpdateVisibility();
      try {
        const { data: sessionData, error: sessionError } = await db.auth.getSession();
        const session = sessionData?.session;
        if (sessionError || !session) {
          usuarioAtual = null;
          document.getElementById('auth-modal').classList.add('active');
          return;
        }
        const { data: perfil, error } = await db.from('perfis_usuarios')
          .select('id,nome,email,cargo,status,is_owner,auth_user_id')
          .eq('auth_user_id', session.user.id).maybeSingle();
        if (error || !perfil || perfil.status !== 'ativo') {
          await db.auth.signOut();
          usuarioAtual = null;
          document.getElementById('auth-modal').classList.add('active');
          return;
        }
        usuarioAtual = perfil;
        document.getElementById('auth-modal').classList.remove('active');
        await inicializarAppComUsuario();
      } catch (e) {
        console.error('Falha ao validar sessão Auth:', e);
        await db.auth.signOut();
        document.getElementById('auth-modal').classList.add('active');
      }
    }

    async function inicializarAppComUsuario() {
      camaleoUpdateVisibility();
      document.getElementById('current-user-name').innerText = usuarioAtual.nome;
      document.getElementById('current-user-role').innerText = usuarioAtual.cargo;

      const eAdm = usuarioAtual.cargo === 'ADM';
      document.getElementById('btn-novo-produto').style.display = eAdm ? 'inline-flex' : 'none';
      document.querySelectorAll('.nav-tabs .tab-btn').forEach(btn => {
        btn.style.display = (eAdm || btn.dataset.tab === 'vendas') ? '' : 'none';
      });
      document.querySelectorAll('.admin-only-metric').forEach(node => { node.style.display = eAdm ? '' : 'none'; });
      if (getEl('header-role')) getEl('header-role').textContent = eAdm ? 'ADMINISTRADOR' : 'VENDEDOR';
      if (getEl('user-name-side')) getEl('user-name-side').textContent = usuarioAtual.nome || 'Usuário';
      if (getEl('welcome-name')) getEl('welcome-name').textContent = (usuarioAtual.nome || 'equipe').split(' ')[0];
      if (getEl('header-initial')) getEl('header-initial').textContent = (usuarioAtual.nome || 'H').charAt(0).toUpperCase();
      if (getEl('header-initial-top')) getEl('header-initial-top').textContent = (usuarioAtual.nome || 'H').charAt(0).toUpperCase();
      if (getEl('user-role-side')) getEl('user-role-side').textContent = eAdm ? 'Administrador' : 'Vendedor';
      mudarAba('vendas', document.querySelector('.nav-tabs .tab-btn[data-tab="vendas"]'));

      await carregarProdutos();
      await carregarVendas();
      await carregarDespesasExtras();
      if (usuarioAtual.cargo === 'ADM') {
        await carregarUsuarios();
        await carregarSolicitacoesExclusao();
      }

      renderizarVendas();
      renderizarEstoque();
      renderizarEquipe();
      atualizarFinanceiro();
      renderizarHistoricoVendas();
      renderizarRelatorioVendedores();
      atualizarIndicadoresInterface();
      if (eAdm) iniciarRotinaBackupDiario();
      
      // Executa diagnósticos de IA na inicialização
      gerarDiagnosticoEstoqueIA();
      gerarDiagnosticoFinanceiroIA();
    }

    // --- AUTH FLOW ---

    function mudarAuthTab(tab) {
      document.getElementById('btn-auth-login').classList.toggle('active', tab === 'login');
      document.getElementById('btn-auth-signup').classList.toggle('active', tab === 'signup');
      document.getElementById('btn-auth-reset').classList.toggle('active', tab === 'reset');
      
      document.getElementById('form-login').style.display = tab === 'login' ? 'block' : 'none';
      document.getElementById('form-signup').style.display = tab === 'signup' ? 'block' : 'none';
      document.getElementById('form-reset').style.display = tab === 'reset' ? 'block' : 'none';
    }

    function avaliarSenha(senha, barId, hintId) {
      const bar = document.getElementById(barId);
      const hint = document.getElementById(hintId);
      let score = 0;
      if (senha.length >= 8) score++;
      if (/[A-Z]/.test(senha)) score++;
      if (/[a-z]/.test(senha)) score++;
      if (/[0-9]/.test(senha) || /[^A-Za-z0-9]/.test(senha)) score++;

      if (score <= 1) {
        bar.style.width = '25%'; bar.style.backgroundColor = '#E53935';
        hint.innerText = 'Senha Fraca.';
      } else if (score <= 3) {
        bar.style.width = '60%'; bar.style.backgroundColor = '#FF9800';
        hint.innerText = 'Senha Média.';
      } else {
        bar.style.width = '100%'; bar.style.backgroundColor = '#32D704';
        hint.innerText = 'Senha Forte e Segura!';
      }
    }

    async function processarLogin() {
      const email = document.getElementById('login-email').value.trim();
      const senha = document.getElementById('login-senha').value;
      const btn = document.querySelector('#form-login button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Conectando...'; }
      try {
        const bridge = await fetch(`${SUPABASE_URL}/functions/v1/hend-auth-bridge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
          body: JSON.stringify({ email, password: senha })
        });
        const migrated = await bridge.json();
        if (!bridge.ok) return alert(migrated.error || 'Não foi possível validar sua conta.');
        const { data: auth, error: authError } = await db.auth.signInWithPassword({ email, password: senha });
        if (authError || !auth.user) return alert('Não foi possível entrar. Confira sua senha ou use a recuperação de acesso.');
        const { data: perfil, error } = await db.from('perfis_usuarios')
          .select('id,nome,email,cargo,status,is_owner,auth_user_id')
          .eq('auth_user_id', auth.user.id).maybeSingle();
        if (error || !perfil || perfil.status !== 'ativo') {
          await db.auth.signOut();
          return alert(perfil?.status === 'bloqueado' ? 'Acesso bloqueado pelo administrador.' : 'Seu cadastro não está ativo. Fale com um administrador.');
        }
        usuarioAtual = perfil;
        document.getElementById('auth-modal').classList.remove('active');
        await inicializarAppComUsuario();
      } catch (e) {
        console.error('Falha no login:', e);
        alert('Não foi possível conectar ao serviço de autenticação. Tente novamente.');
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = 'Entrar no sistema <span>↗</span>'; }
      }
    }

    async function processarSolicitacaoCadastro() {
      const nome = document.getElementById('signup-nome').value.trim();
      const email = document.getElementById('signup-email').value.trim().toLowerCase();
      const senha = document.getElementById('signup-senha').value;
      const confirm = document.getElementById('signup-senha-confirm').value;
      if (senha !== confirm) return alert('As senhas digitadas não coincidem.');
      if (senha.length < 8) return alert('Crie uma senha com pelo menos 8 caracteres.');
      try {
        const response = await fetch(SUPABASE_URL + '/functions/v1/hend-user-admin', {
          method:'POST', headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY},
          body:JSON.stringify({action:'register_request',nome,email,password:senha})
        });
        const result = await response.json();
        if (!response.ok) return alert(result.error || 'Não foi possível enviar seu cadastro.');
        alert(result.message || 'Solicitação enviada ao administrador.');
        mudarAuthTab('login');
        document.getElementById('login-email').value = email;
      } catch(e) { alert('Falha ao conectar ao serviço de cadastro. Tente novamente.'); }
    }

    async function processarRecuperacaoSenha() {
      const email = document.getElementById('reset-email').value.trim();
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (error) return alert('Não foi possível enviar a recuperação: ' + error.message);
      alert('Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.');
      mudarAuthTab('login');
    }

    function salvarSessao(usr) {
      const perfilSeguro = { id: usr.id, nome: usr.nome, email: usr.email, cargo: usr.cargo, status: usr.status, is_owner: !!usr.is_owner };
      localStorage.setItem('hend_user_session', JSON.stringify({ user: perfilSeguro, timestamp: Date.now() }));
    }

    async function fazerLogout() {
      try { await db.auth.signOut(); } catch (e) { console.warn(e); }
      localStorage.removeItem('hend_user_session');
      usuarioAtual = null;
      location.reload();
    }

    function abrirModalMinhaSenha() {
      fecharModais();
      document.getElementById('modal-minha-senha').classList.add('active');
    }

    async function salvarMinhaNovaSenha() {
      const atual = document.getElementById('my-pwd-atual').value;
      const nova = document.getElementById('my-pwd-nova').value;
      const confirm = document.getElementById('my-pwd-nova-confirm').value;
      if (!usuarioAtual) return;
      if (nova !== confirm) return alert('As novas senhas não coincidem.');
      if (nova.length < 8) return alert('A nova senha deve ter pelo menos 8 caracteres.');
      const { data: authData } = await db.auth.getUser();
      if (!authData?.user) return alert('Sua sessão expirou. Entre novamente.');
      if (atual) {
        const { error: verifyError } = await db.auth.signInWithPassword({ email: usuarioAtual.email, password: atual });
        if (verifyError) return alert('Sua senha atual está incorreta.');
      }
      const { error } = await db.auth.updateUser({ password: nova });
      if (error) return alert('Não foi possível alterar a senha: ' + error.message);
      alert('Senha alterada com segurança pelo Supabase Auth.');
      fecharModais();
    }

    // --- NAVEGAÇÃO DE ABAS ---

    function mudarAba(aba, el) {
      if (!['vendas', 'estoque', 'financeiro', 'equipe'].includes(aba)) return;
      if (usuarioAtual && usuarioAtual.cargo !== 'ADM' && aba !== 'vendas') {
        return alert('Acesso restrito apenas para Administradores.');
      }

      document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === aba));
      
      document.getElementById(`tab-${aba}`).classList.add('active');
      const nomesAbas = { vendas: 'Ponto de venda', estoque: 'Estoque', financeiro: 'Financeiro', equipe: 'Equipe' };
      if (getEl('topbar-current')) getEl('topbar-current').textContent = nomesAbas[aba] || 'Hend Drinks';

      document.getElementById('pdv-bar').style.display = (aba === 'vendas' && vendaSessaoAtiva) ? 'flex' : 'none';
      if (aba === 'financeiro') {
        renderizarGrafico();
        renderizarHistoricoVendas();
        renderizarRelatorioVendedores();
        gerarDiagnosticoFinanceiroIA();
      } else if (aba === 'estoque') {
        gerarDiagnosticoEstoqueIA();
      }
    }

    // --- CARREGAMENTO DE DADOS ---

    async function carregarProdutos() {
      const { data } = await db.from('produtos').select('*').order('nome');
      if (data) produtos = data;
    }

    async function carregarVendas() {
      const { data } = await db.from('vendas').select('*').order('created_at', { ascending: false });
      if (data) vendas = data;
    }

    async function carregarDespesasExtras() {
      const { data } = await db.from('despesas_extras').select('*').order('created_at', { ascending: false });
      if (data) despesasExtras = data || [];
    }

    async function carregarUsuarios() {
      const { data } = await db.from('perfis_usuarios').select('id,nome,email,cargo,status,created_at,is_owner,auth_user_id').order('created_at', { ascending: false });
      if (data) usuariosList = data || [];
    }

    // --- ANÁLISE COMPLETA DE IA DEDICADA ---

    function gerarDiagnosticoEstoqueIA() {
      const target = document.getElementById('ai-estoque-result');
      if (!produtos || produtos.length === 0) {
        target.innerHTML = "Nenhum produto cadastrado para análise.";
        return;
      }

      const zerados = produtos.filter(p => safeNumber(p.estoque) <= 0);
      const criticos = produtos.filter(p => safeNumber(p.estoque) > 0 && safeNumber(p.estoque) <= 5);
      const altaMargem = [...produtos].sort((a,b) => ((Number(b.preco)-Number(b.custo)-Number(b.comissao)) - (Number(a.preco)-Number(a.custo)-Number(a.comissao))))[0];

      let html = `<p><strong>Análise de Reposição & Giro de Estoque:</strong></p><ul>`;

      if (zerados.length > 0) {
        html += `<li style="color:var(--color-alert-danger);">🚨 <strong>ESTOQUE ZERADO:</strong> ${zerados.map(p => escapeHtml(p.nome)).join(', ')}. Necessário compra imediata!</li>`;
      } else {
        html += `<li>✅ Nenhum produto totalmente esgotado no momento.</li>`;
      }

      if (criticos.length > 0) {
        html += `<li style="color:var(--color-alert-warning);">⚠️ <strong>NÍVEL CRÍTICO (≤5 un):</strong> ${criticos.map(p => `${escapeHtml(p.nome)} (${p.estoque} un)`).join(', ')}. Sugere-se pedido de reposição.</li>`;
      } else {
        html += `<li>📦 Níveis de estoque regularizados acima do limite mínimo de segurança.</li>`;
      }

      if (altaMargem) {
        const margemLucro = (Number(altaMargem.preco) > 0 ? ((Number(altaMargem.preco) - Number(altaMargem.custo) - Number(altaMargem.comissao)) / Number(altaMargem.preco)) * 100 : 0).toFixed(0);
        html += `<li>💡 <strong>DESTAQUE DE MARGEM:</strong> <strong>${escapeHtml(altaMargem.nome)}</strong> gera a maior margem líquida da distribuidora (<strong>${margemLucro}% de lucro</strong> por unidade). Garanta estoque no final de semana!</li>`;
      }

      html += `</ul>`;
      target.innerHTML = html;
    }

    function gerarDiagnosticoFinanceiroIA() {
      const target = document.getElementById('ai-financeiro-result');
      if (!target) return;
      const r = calcularResumoFinanceiro();
      const vendasValidas = r.vendasValidas;
      const pagamentosCount = {};
      const vendedorVendas = {};
      vendasValidas.forEach(v => {
        const pagamento = v.forma_pagamento || 'Não informado';
        pagamentosCount[pagamento] = (pagamentosCount[pagamento] || 0) + 1;
        const nome = v.vendedor_nome || 'Vendedor';
        vendedorVendas[nome] = (vendedorVendas[nome] || 0) + numeroFinanceiro(v.total);
      });
      const topPagamento = Object.keys(pagamentosCount).sort((a, b) => pagamentosCount[b] - pagamentosCount[a])[0] || 'Sem vendas';
      const topVendedor = Object.keys(vendedorVendas).sort((a, b) => vendedorVendas[b] - vendedorVendas[a])[0] || 'N/A';
      const margem = r.faturamento > 0 ? `${r.margem.toFixed(1).replace('.', ',')}%` : '0,0%';
      const situacao = r.lucro >= 0 ? 'Resultado positivo' : 'Resultado negativo';

      let html = `<p><strong>Resumo de Saúde Financeira & Destaques:</strong></p><ul>`;
      html += `<li>📈 <strong>Resultado operacional estimado:</strong> <strong>${moeda(r.lucro)}</strong> (${situacao}).</li>`;
      html += `<li>📊 <strong>Margem estimada:</strong> <strong>${margem}</strong> sobre o faturamento.</li>`;
      html += `<li>🏷️ <strong>Ticket médio:</strong> <strong>${moeda(r.ticketMedio)}</strong> em ${r.quantidadeVendas} vendas válidas.</li>`;
      html += `<li>💳 <strong>Pagamento mais usado:</strong> <strong>${escapeHtml(topPagamento)}</strong> (${pagamentosCount[topPagamento] || 0} vendas).</li>`;
      html += `<li>🏆 <strong>Maior faturamento por vendedor:</strong> <strong>${escapeHtml(topVendedor)}</strong> (${moeda(vendedorVendas[topVendedor] || 0)}).</li>`;
      html += `<li>🧾 <strong>Composição:</strong> faturamento − CMV − comissões − despesas extras. Aportes/entradas extras ficam separados e não são tratados como lucro de venda.</li>`;
      if (r.vendasSemCustoCompleto > 0) html += `<li>⚠️ <strong>Atenção:</strong> ${r.vendasSemCustoCompleto} venda(s) não têm todos os custos dos itens salvos. O CMV e o lucro podem estar subestimados/incompletos.</li>`;
      if (r.registrosInvalidos.length > 0) html += `<li>⚠️ ${r.registrosInvalidos.length} registro(s) com valor vazio, inválido ou não positivo foram ignorados para evitar distorções.</li>`;
      if (r.quantidadeVendas === 0 && r.despesas > 0) html += `<li>ℹ️ Ainda não há vendas válidas; as despesas lançadas aparecem como custo e podem gerar resultado negativo.</li>`;
      html += `</ul>`;
      target.innerHTML = html;
    }

    // --- RELATÓRIO DE VENDEDORES & COMISSÕES ---

    function renderizarRelatorioVendedores() {
      const tbody = document.getElementById('tabela-vendedores-comissoes');
      if (!tbody) return;
      const vendasValidas = calcularResumoFinanceiro().vendasValidas;
      if (!vendasValidas.length) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--color-text-muted);">Nenhuma venda válida registrada ainda.</td></tr>';
        return;
      }
      const resumo = {};
      vendasValidas.forEach(v => {
        const nome = v.vendedor_nome || 'Não Identificado';
        if (!resumo[nome]) resumo[nome] = { qtd: 0, totalCentavos: 0, comissaoCentavos: 0 };
        resumo[nome].qtd += 1;
        resumo[nome].totalCentavos += centavos(v.total);
        if (v.comissao_total !== null && v.comissao_total !== undefined && v.comissao_total !== '') {
          resumo[nome].comissaoCentavos += Math.max(0, centavos(v.comissao_total));
        } else {
          resumo[nome].comissaoCentavos += itensDaVenda(v).reduce((soma, item) => soma + Math.max(0, centavos(numeroFinanceiro(item.comissao) * numeroFinanceiro(item.quantidade))), 0);
        }
      });
      tbody.innerHTML = Object.keys(resumo).sort((a,b) => resumo[b].totalCentavos - resumo[a].totalCentavos).map(vendedor => `
        <tr>
          <td><strong>${escapeHtml(vendedor)}</strong></td>
          <td>${resumo[vendedor].qtd} vendas</td>
          <td style="color:var(--color-primary);font-weight:700;">${moeda(resumo[vendedor].totalCentavos / 100)}</td>
          <td style="color:var(--color-alert-warning);font-weight:700;">${moeda(resumo[vendedor].comissaoCentavos / 100)}</td>
        </tr>
      `).join('');
    }

    // --- VENDAS & PDV ---

    function iniciarSessaoVenda() {
      if (!usuarioAtual || usuarioAtual.status !== 'ativo') return alert('Faça login com um usuário ativo para iniciar as vendas.');
      vendaSessaoAtiva = true;
      document.getElementById('venda-state-closed').style.display = 'none';
      document.getElementById('venda-state-open').style.display = 'block';
      document.getElementById('pdv-bar').style.display = 'flex';
      renderizarVendas();
    }

    function renderizarVendas() {
      const grid = document.getElementById('grid-vendas-produtos');
      if (!vendaSessaoAtiva) return;

      const termo = (getEl('busca-produtos-pdv')?.value || '').trim().toLocaleLowerCase('pt-BR');
      const filtrados = produtos.filter(p =>
        (categoriaFiltroVendas === 'Todos' || p.categoria === categoriaFiltroVendas) &&
        (!termo || String(p.nome || '').toLocaleLowerCase('pt-BR').includes(termo))
      );
      grid.innerHTML = filtrados.length ? filtrados.map(p => `
        <button type="button" class="product-card ${safeNumber(p.estoque) <= 5 ? (safeNumber(p.estoque) <= 0 ? 'danger' : 'warning') : ''}" onclick="adicionarAoCarrinho('${p.id}')" ${safeNumber(p.estoque) <= 0 ? 'disabled' : ''}>
          ${p.imagem_url ? `<span class="product-photo-wrap"><img class="product-photo" src="${escapeHtml(p.imagem_url)}" alt="${escapeHtml(p.nome)}" loading="lazy"></span>` : `<span class="product-photo-wrap"><span class="product-photo-placeholder">${p.categoria === 'Energéticos' ? 'ϟ' : p.categoria === 'Refrigerantes' ? '◉' : p.categoria === 'Sucos' ? '◍' : '✦'}</span></span>`}
          <span class="product-card-top"><span class="product-category">${escapeHtml(p.categoria || 'Outros')}</span><span class="product-add">+</span></span>
          <span class="product-name">${escapeHtml(p.nome)}</span>
          <span class="product-price">${moeda(p.preco)}</span>
          <span class="product-stock">${safeNumber(p.estoque) > 0 ? `Disponível · ${safeNumber(p.estoque)} un.` : 'Sem estoque'}</span>
        </button>
      `).join('') : '<div class="empty-state empty-state-wide"><span class="empty-icon">⌕</span><strong>Nenhum produto encontrado</strong><span>Altere a busca ou selecione outra categoria.</span></div>';
    }

    function filtrarVendasCategoria(cat, el) {
      categoriaFiltroVendas = cat;
      document.querySelectorAll('#vendas-categorias .pill').forEach(p => p.classList.remove('active'));
      if (el) el.classList.add('active');
      renderizarVendas();
    }

    function adicionarAoCarrinho(id) {
      const prod = produtos.find(p => p.id === id);
      if (!prod || prod.estoque <= 0) return alert('Produto indisponível ou sem estoque!');

      const itemExistente = carrinho.find(c => c.produto_id === id);
      if (itemExistente) {
        if (itemExistente.quantidade >= prod.estoque) {
          return alert('Quantidade máxima disponível em estoque atingida.');
        }
        itemExistente.quantidade++;
      } else {
        carrinho.push({
          produto_id: prod.id,
          nome: prod.nome,
          preco: Number(prod.preco),
          custo: Number(prod.custo),
          comissao: Number(prod.comissao),
          quantidade: 1
        });
      }
      atualizarCarrinhoBar();
    }

    function alterarQtdCarrinho(id, delta) {
      const idx = carrinho.findIndex(c => c.produto_id === id);
      if (idx === -1) return;

      const item = carrinho[idx];
      const prod = produtos.find(p => p.id === id);

      if (delta > 0 && item.quantidade >= prod.estoque) {
        return alert('Limite de estoque atingido.');
      }

      item.quantidade += delta;
      if (item.quantidade <= 0) {
        carrinho.splice(idx, 1);
      }
      atualizarCarrinhoBar();
      verCarrinhoDetalhes();
    }

    function removerItemCarrinho(id) {
      carrinho = carrinho.filter(c => c.produto_id !== id);
      atualizarCarrinhoBar();
      verCarrinhoDetalhes();
    }

    function atualizarCarrinhoBar() {
      const totalItens = carrinho.reduce((s, i) => s + i.quantidade, 0);
      const valorTotal = carrinho.reduce((s, i) => s + (i.preco * i.quantidade), 0);

      document.getElementById('cart-count').innerText = totalItens;
      document.getElementById('cart-total').innerText = `R$ ${valorTotal.toFixed(2)}`;
    }

    function verCarrinhoDetalhes() {
      const lista = document.getElementById('carrinho-itens-lista');
      if (carrinho.length === 0) {
        lista.innerHTML = '<p style="color: var(--color-text-muted); text-align: center; padding: 20px;">Nenhum produto no carrinho.</p>';
      } else {
        lista.innerHTML = carrinho.map(item => `
          <div class="cart-item-row">
            <div class="cart-item-info">
              <span class="cart-item-title">${escapeHtml(item.nome)}</span>
              <span class="cart-item-sub">R$ ${item.preco.toFixed(2)} x ${item.quantidade} = R$ ${(item.preco * item.quantidade).toFixed(2)}</span>
            </div>
            <div class="cart-item-controls">
              <button class="btn-qty" onclick="alterarQtdCarrinho('${item.produto_id}', -1)">-</button>
              <span style="font-weight: bold; width: 20px; text-align: center;">${item.quantidade}</span>
              <button class="btn-qty" onclick="alterarQtdCarrinho('${item.produto_id}', 1)">+</button>
              <button class="btn-qty" style="color: var(--color-alert-danger);" onclick="removerItemCarrinho('${item.produto_id}')">🗑️</button>
            </div>
          </div>
        `).join('');
      }

      const valorTotal = carrinho.reduce((s, i) => s + (i.preco * i.quantidade), 0);
      document.getElementById('carrinho-modal-total').innerText = `R$ ${valorTotal.toFixed(2)}`;
      document.getElementById('modal-carrinho').classList.add('active');
    }

    function abrirModalFinalizarVenda() {
      if (carrinho.length === 0) return alert('Adicione pelo menos um produto ao carrinho.');
      const valorTotal = carrinho.reduce((s, i) => s + (i.preco * i.quantidade), 0);
      document.getElementById('venda-valor-final').value = valorTotal.toFixed(2);
      document.getElementById('modal-venda').classList.add('active');
    }

    async function confirmarVendaBD() {
      if (!usuarioAtual || !vendaSessaoAtiva) return alert('Abra o caixa antes de finalizar uma venda.');
      if (!carrinho.length) return alert('O carrinho está vazio.');
      const valorFinal = Number(document.getElementById('venda-valor-final').value);
      const pagamento = document.getElementById('venda-pagamento').value;
      if (!Number.isFinite(valorFinal) || valorFinal <= 0) return alert('Informe um valor total válido, maior que zero.');
      const itens = carrinho.map(item => ({ produto_id: item.produto_id, quantidade: Number(item.quantidade), preco: Number(item.preco) }));
      const { data: saleId, error } = await db.rpc('hend_register_sale', {
        p_profile_id: usuarioAtual.id,
        p_total: valorFinal,
        p_payment: pagamento,
        p_items: itens
      });
      if (error || !saleId) {
        console.error('Falha ao registrar venda:', error);
        return alert(error?.message?.includes('Estoque insuficiente') ? error.message : 'Não foi possível registrar a venda. Atualize o estoque e tente novamente.');
      }
      alert('Venda gravada com sucesso!');
      carrinho = [];
      atualizarCarrinhoBar();
      fecharModais();
      await carregarProdutos();
      await carregarVendas();
      renderizarVendas();
      renderizarEstoque();
      atualizarFinanceiro();
      renderizarHistoricoVendas();
      renderizarRelatorioVendedores();
      gerarDiagnosticoEstoqueIA();
      gerarDiagnosticoFinanceiroIA();
    }

    function fecharCaixaDoDia() {
      if (confirm('Deseja realmente fechar o caixa do dia?')) {
        vendaSessaoAtiva = false;
        carrinho = [];
        atualizarCarrinhoBar();
        document.getElementById('venda-state-closed').style.display = 'block';
        document.getElementById('venda-state-open').style.display = 'none';
        document.getElementById('pdv-bar').style.display = 'none';
        alert('Caixa do dia fechado com sucesso.');
      }
    }

    // --- HISTÓRICO E REMOÇÃO INDIVIDUAL DE VENDAS ---

    function renderizarHistoricoVendas() {
      const div = document.getElementById('lista-historico-vendas');
      if (!vendas || vendas.length === 0) {
        div.innerHTML = '<p style="font-size: 0.8rem; color: var(--color-text-muted);">Nenhuma venda registrada até o momento.</p>';
        return;
      }

      const eAdm = usuarioAtual && usuarioAtual.cargo === 'ADM';
      div.innerHTML = vendas.slice(0, 20).map(v => {
        const dataStr = v.created_at ? new Date(v.created_at).toLocaleString('pt-BR') : 'Data não informada';
        const quantidadeItens = itensDaVenda(v).reduce((soma, item) => soma + Math.max(0, numeroFinanceiro(item.quantidade)), 0);
        return `
          <div class="venda-row" role="button" tabindex="0" aria-label="Ver detalhes da venda de ${moeda(v.total)}" onclick="abrirDetalheVenda('${escapeHtml(v.id)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();abrirDetalheVenda('${escapeHtml(v.id)}')}">
            <div class="venda-row-main">
              <div class="user-info-text">
                <span class="user-name-title">${moeda(v.total)} (${escapeHtml(v.forma_pagamento || 'Não informado')})</span>
                <span class="user-email-sub">${escapeHtml(dataStr)} • Vendedor: ${escapeHtml(v.vendedor_nome || 'N/A')} • ${quantidadeItens} item(ns)</span>
              </div>
              <span class="venda-row-hint">VER ITENS ›</span>
            </div>
            ${eAdm ? `
              <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();excluirVendaIndividual('${escapeHtml(v.id)}')" title="Remover esta Venda Teste">🗑️ Excluir</button>
            ` : ''}
          </div>
        `;
      }).join('');
    }

    function abrirDetalheVenda(vendaId) {
      const venda = vendas.find(v => String(v.id) === String(vendaId));
      if (!venda) return alert('Não foi possível localizar essa venda. Atualize o histórico e tente novamente.');
      const itens = itensDaVenda(venda);
      const somaItens = itens.reduce((soma, item) => soma + numeroFinanceiro(item.preco) * numeroFinanceiro(item.quantidade), 0);
      const totalVenda = numeroFinanceiro(venda.total);
      const diferenca = totalVenda - somaItens;
      const dataStr = venda.created_at ? new Date(venda.created_at).toLocaleString('pt-BR') : 'Data não informada';
      const lista = itens.length ? itens.map(item => {
        const nome = item.nome || item.produto_nome || 'Produto sem nome salvo';
        const qtd = numeroFinanceiro(item.quantidade);
        const unitario = numeroFinanceiro(item.preco);
        const subtotal = unitario * qtd;
        return `<div class="sale-detail-item"><div><strong>${escapeHtml(nome)}</strong><small>${qtd} × ${moeda(unitario)} por unidade</small></div><div class="sale-detail-price">${moeda(subtotal)}</div></div>`;
      }).join('') : '<p style="padding:15px 0;color:var(--muted);font-size:11px">Esta venda não possui os itens detalhados salvos no banco de dados. O sistema só consegue mostrar os dados que foram registrados na época da venda.</p>';
      const ajuste = Math.abs(diferenca) >= 0.01 ? `<div><span>${diferenca < 0 ? 'Desconto/ajuste' : 'Acréscimo/ajuste'}</span><strong>${moeda(diferenca)}</strong></div>` : '';
      document.getElementById('detalhe-venda-conteudo').innerHTML = `
        <div class="sale-detail-meta">
          <div><small>DATA E HORA</small><strong>${escapeHtml(dataStr)}</strong></div>
          <div><small>FORMA DE PAGAMENTO</small><strong>${escapeHtml(venda.forma_pagamento || 'Não informada')}</strong></div>
          <div><small>VENDEDOR</small><strong>${escapeHtml(venda.vendedor_nome || 'Não informado')}</strong></div>
          <div><small>QUANTIDADE DE ITENS</small><strong>${itens.reduce((s,i)=>s+Math.max(0,numeroFinanceiro(i.quantidade)),0)}</strong></div>
        </div>
        <div class="section-kicker" style="margin-top:15px">PRODUTOS REGISTRADOS</div>
        <div class="sale-detail-list">${lista}</div>
        <div class="sale-detail-summary">
          <div><span>Subtotal dos produtos</span><strong>${moeda(somaItens)}</strong></div>
          ${ajuste}
          <div class="sale-detail-grand"><span>TOTAL DA VENDA</span><strong>${moeda(totalVenda)}</strong></div>
        </div>
        <p style="font-size:9px;color:var(--muted);line-height:1.5;margin:12px 2px 0">O detalhamento reflete os itens salvos no momento do lançamento. Vendas antigas sem itens registrados não podem ser reconstruídas automaticamente.</p>
      `;
      document.getElementById('modal-detalhe-venda').classList.add('active');
    }

    async function excluirVendaIndividual(vendaId) {
      if (!exigirAdmin()) return;
      if (!confirm('Deseja realmente excluir esta venda? O valor será removido do relatório financeiro.')) return;

      const { error } = await db.rpc('hend_delete_sale', { p_sale_id: vendaId });
      if (error) {
        console.error('Falha ao estornar venda:', error);
        return alert(error.message || 'Não foi possível estornar a venda. Nenhum dado foi alterado.');
      }

      alert('Venda estornada. O estoque dos produtos foi restaurado e o registro saiu dos relatórios.');
      await carregarVendas();
      atualizarFinanceiro();
      renderizarHistoricoVendas();
      renderizarRelatorioVendedores();
      gerarDiagnosticoFinanceiroIA();
    }

    // --- ESTOQUE ---

    function renderizarEstoque() {
      const grid = document.getElementById('grid-estoque-produtos');
      const eAdm = usuarioAtual && usuarioAtual.cargo === 'ADM';
      const termo = (getEl('busca-estoque')?.value || '').trim().toLocaleLowerCase('pt-BR');
      const filtrados = produtos.filter(p => !termo || String(p.nome || '').toLocaleLowerCase('pt-BR').includes(termo) || String(p.categoria || '').toLocaleLowerCase('pt-BR').includes(termo));
      atualizarIndicadoresInterface();
      if (!filtrados.length) {
        grid.innerHTML = '<div class="empty-state empty-state-wide"><span class="empty-icon">▤</span><strong>Nenhum produto encontrado</strong><span>Cadastre um item ou ajuste os filtros.</span></div>';
        return;
      }
      grid.innerHTML = filtrados.map(p => {
        const saldo = safeNumber(p.estoque);
        const nivel = saldo <= 0 ? 'danger' : saldo <= 5 ? 'warning' : 'normal';
        const acoes = eAdm
          ? `<div class="stock-adjust"><button class="btn-qty" onclick="alterarEstoqueDirect('${p.id}', -1)" aria-label="Diminuir estoque">−</button><span>${saldo} <small>un.</small></span><button class="btn-qty" onclick="alterarEstoqueDirect('${p.id}', 1)" aria-label="Aumentar estoque">+</button></div>`
          : `<div class="product-stock">Saldo disponível: <strong>${saldo} un.</strong></div>`;
        const acoesEdicao = eAdm
          ? `<div class="product-card-actions"><button class="btn-card-action" onclick="editarProduto('${p.id}')" title="Editar produto" aria-label="Editar ${escapeHtml(p.nome)}">✎</button><button class="btn-card-action danger-action" onclick="excluirProduto('${p.id}')" title="Excluir produto" aria-label="Excluir ${escapeHtml(p.nome)}">×</button></div>`
          : '';
        return `<article class="stock-card ${nivel}">
          ${p.imagem_url ? `<div class="product-photo-wrap"><img class="product-photo" src="${escapeHtml(p.imagem_url)}" alt="${escapeHtml(p.nome)}" loading="lazy"></div>` : `<div class="product-photo-wrap"><span class="product-photo-placeholder">${p.categoria === 'Energéticos' ? 'ϟ' : p.categoria === 'Refrigerantes' ? '◉' : p.categoria === 'Sucos' ? '◍' : '✦'}</span></div>`}
          <div class="stock-card-head"><span class="stock-icon">${p.categoria === 'Energéticos' ? 'ϟ' : p.categoria === 'Refrigerantes' ? '◉' : p.categoria === 'Sucos' ? '◍' : '✦'}</span><span class="stock-status status-${nivel}">${saldo <= 0 ? 'Esgotado' : saldo <= 5 ? 'Estoque crítico' : 'Em estoque'}</span>${acoesEdicao}</div>
          <div class="product-category">${escapeHtml(p.categoria || 'Outros')}</div><div class="product-name">${escapeHtml(p.nome)}</div>
          <div class="stock-card-price">${moeda(p.preco)} <small>preço de venda</small></div>
          <div class="stock-meta"><span>Custo <strong>${moeda(p.custo)}</strong></span><span>Comissão <strong>${moeda(p.comissao)}</strong></span></div>
          <div class="stock-level"><div class="stock-level-label"><span>Disponibilidade</span><strong>${saldo} un.</strong></div><div class="stock-track"><span style="width:${Math.min(100,Math.max(0,saldo/30*100))}%"></span></div></div>${acoes}
        </article>`;
      }).join('');
    }

    async function alterarEstoqueDirect(id, delta) {
      if (!exigirAdmin()) return;
      const prod = produtos.find(p => p.id === id);
      if (!prod) return;
      const novoSaldo = Math.max(0, safeNumber(prod.estoque) + delta);
      const { error } = await db.from('produtos').update({ estoque: novoSaldo }).eq('id', id);
      if (error) return alert('Não foi possível atualizar o estoque: ' + error.message);
      if (delta > 0) registrarEntradaMetaEstoque(delta * Math.max(0, safeNumber(prod.custo)));
      await carregarProdutos();
      renderizarEstoque();
      renderizarVendas();
      atualizarFinanceiro();
      gerarDiagnosticoEstoqueIA();
    }

    function editarProduto(id) {
      if (!exigirAdmin()) return;
      const prod = produtos.find(p => p.id === id);
      if (!prod) return;

      document.getElementById('modal-produto-titulo').innerText = 'Editar Produto';
      document.getElementById('prod-id').value = prod.id;
      document.getElementById('prod-nome').value = prod.nome;
      document.getElementById('prod-categoria').value = prod.categoria;
      document.getElementById('prod-custo').value = prod.custo;
      document.getElementById('prod-preco').value = prod.preco;
      document.getElementById('prod-comissao').value = prod.comissao;
      document.getElementById('prod-qtd').value = prod.estoque;
      fotoProdutoAtual = prod.imagem_url || null;
      document.getElementById('prod-imagem').value = '';
      const preview = document.getElementById('prod-imagem-preview'); preview.src = fotoProdutoAtual || ''; preview.classList.toggle('visible', !!fotoProdutoAtual);

      document.getElementById('modal-produto').classList.add('active');
    }

    async function excluirProduto(id) {
      if (!exigirAdmin()) return;
      if (confirm('Tem certeza que deseja excluir este produto do estoque?')) {
        await db.from('produtos').delete().eq('id', id);
        await carregarProdutos();
        renderizarEstoque();
        renderizarVendas();
        gerarDiagnosticoEstoqueIA();
      }
    }

    async function salvarProduto() {
      if (!exigirAdmin()) return;
      const id = document.getElementById('prod-id').value;
      const nome = document.getElementById('prod-nome').value.trim();
      const categoria = document.getElementById('prod-categoria').value;
      const custo = parseFloat(document.getElementById('prod-custo').value) || 0;
      const preco = parseFloat(document.getElementById('prod-preco').value) || 0;
      const comissao = parseFloat(document.getElementById('prod-comissao').value) || 0;
      const estoque = parseInt(document.getElementById('prod-qtd').value) || 0;
      const arquivoFoto = document.getElementById('prod-imagem').files?.[0];

      if (!nome) return alert('Por favor, informe o nome do produto.');
      if (custo < 0 || preco <= 0 || comissao < 0 || estoque < 0) return alert('Confira os valores: custo, comissão e estoque não podem ser negativos, e o preço de venda deve ser maior que zero.');
      if (arquivoFoto) {
        if (!arquivoFoto.type.startsWith('image/')) return alert('Selecione um arquivo de imagem válido.');
        if (arquivoFoto.size > 50 * 1024 * 1024) return alert('A foto deve ter no máximo 50 MB.');
        try { fotoProdutoAtual = await compactarFotoProduto(arquivoFoto); }
        catch (e) { return alert('Não foi possível processar a foto selecionada.'); }
      }
      const produtoAnterior = id ? produtos.find(p => p.id === id) : null;
      const quantidadeAdicionada = produtoAnterior ? Math.max(0, estoque - safeNumber(produtoAnterior.estoque)) : estoque;
      const payload = { nome, categoria, custo, preco, comissao, estoque, imagem_url: fotoProdutoAtual || null };
      let result;
      if (id) result = await db.from('produtos').update(payload).eq('id', id);
      else result = await db.from('produtos').insert([payload]);
      if (result?.error) return alert('Erro ao salvar produto: ' + result.error.message);
      if (quantidadeAdicionada > 0) registrarEntradaMetaEstoque(quantidadeAdicionada * Math.max(0, custo));

      fecharModais();
      await carregarProdutos();
      renderizarEstoque();
      renderizarVendas();
      atualizarFinanceiro();
      gerarDiagnosticoEstoqueIA();
    }

    // --- FINANCEIRO & GRÁFICOS ---

    async function atualizarFinanceiro() {
      atualizarMetaEstoque();
      const r = calcularResumoFinanceiro();
      if (getEl('stat-faturamento')) getEl('stat-faturamento').textContent = moeda(r.faturamento);
      if (getEl('stat-cmv')) getEl('stat-cmv').textContent = moeda(r.cmv);
      if (getEl('stat-comissoes')) getEl('stat-comissoes').textContent = moeda(r.comissoes);
      if (getEl('stat-despesas')) getEl('stat-despesas').textContent = moeda(r.despesas);
      if (getEl('stat-entradas')) getEl('stat-entradas').textContent = moeda(r.entradas);
      if (getEl('stat-lucro')) {
        getEl('stat-lucro').textContent = moeda(r.lucro);
        getEl('stat-lucro').classList.toggle('red-value', r.lucro < 0);
        getEl('stat-lucro').classList.toggle('green-value', r.lucro >= 0);
      }
      if (getEl('overview-revenue')) getEl('overview-revenue').textContent = moeda(r.faturamento);
      if (getEl('overview-sales')) getEl('overview-sales').textContent = r.quantidadeVendas;
      if (getEl('overview-sales-count')) getEl('overview-sales-count').textContent = r.quantidadeVendas;
      if (getEl('overview-profit')) getEl('overview-profit').textContent = moeda(r.lucro);

      const warning = getEl('finance-data-warning');
      if (warning) {
        const mensagens = [];
        if (r.vendasSemCustoCompleto > 0) mensagens.push(`<strong>Histórico incompleto:</strong> ${r.vendasSemCustoCompleto} venda(s) não possuem custo salvo em todos os itens. O CMV contabiliza apenas os custos disponíveis, então o lucro exibido pode estar maior que o real. Revise os custos dessas vendas antigas.`);
        if (r.registrosInvalidos.length > 0) mensagens.push(`<strong>Registros ignorados:</strong> ${r.registrosInvalidos.length} lançamento(s) inválido(s) ou venda(s) com total não positivo não entraram no cálculo.`);
        if (r.lucro < 0 && r.faturamento > 0) mensagens.push(`<strong>Resultado negativo:</strong> as despesas, o CMV e as comissões registrados superam o faturamento. O sistema mantém o valor negativo porque não deve esconder um prejuízo real.`);
        if (r.quantidadeVendas === 0 && r.despesas > 0) mensagens.push(`<strong>Sem vendas registradas:</strong> existem despesas de ${moeda(r.despesas)} sem faturamento no período acumulado.`);
        warning.innerHTML = mensagens.join('<br>');
        warning.style.display = mensagens.length ? 'block' : 'none';
      }
    }

    function renderizarGrafico() {
      if (typeof Chart === 'undefined') return;
      const select = getEl('select-grafico-tipo');
      const canvas = getEl('chartFinanceiro');
      if (!select || !canvas) return;
      const vendasValidas = calcularResumoFinanceiro().vendasValidas;
      const tipo = select.value;
      const ctx = canvas.getContext('2d');
      if (chartInstance) chartInstance.destroy();
      let labels = [], dataValues = [], chartType = 'line';
      const agora = new Date();
      const chaveDataLocal = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      if (tipo === 'dia') {
        const dias = [];
        for (let i = 13; i >= 0; i--) { const d = new Date(agora); d.setHours(12,0,0,0); d.setDate(d.getDate()-i); dias.push(d); }
        labels = dias.map(d => d.toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit' }));
        const totais = Object.fromEntries(dias.map(d => [chaveDataLocal(d), 0]));
        vendasValidas.forEach(v => {
          const d = new Date(v.created_at);
          if (!Number.isNaN(d.getTime())) {
            const key = chaveDataLocal(d);
            if (Object.prototype.hasOwnProperty.call(totais, key)) totais[key] += centavos(v.total) / 100;
          }
        });
        dataValues = dias.map(d => totais[chaveDataLocal(d)]);
      } else if (tipo === 'mes') {
        chartType = 'bar';
        labels = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
        const centavosPorMes = new Array(12).fill(0);
        vendasValidas.forEach(v => {
          const d = new Date(v.created_at);
          if (!Number.isNaN(d.getTime()) && d.getFullYear() === agora.getFullYear()) centavosPorMes[d.getMonth()] += centavos(v.total);
        });
        dataValues = centavosPorMes.map(v => v / 100);
      } else {
        chartType = 'doughnut';
        const fp = { 'Pix':0, 'Dinheiro':0, 'Débito':0, 'Crédito':0, 'Outros':0 };
        vendasValidas.forEach(v => {
          const forma = v.forma_pagamento || 'Outros';
          fp[Object.prototype.hasOwnProperty.call(fp, forma) ? forma : 'Outros'] += numeroFinanceiro(v.total);
        });
        labels = Object.keys(fp);
        dataValues = Object.values(fp);
      }
      const gradient = ctx.createLinearGradient(0,0,0,320);
      gradient.addColorStop(0,'rgba(185,243,108,.38)');
      gradient.addColorStop(1,'rgba(185,243,108,.015)');
      const isDonut = chartType === 'doughnut';
      chartInstance = new Chart(ctx, {
        type: chartType,
        data: { labels, datasets: [{ label:'Faturamento', data:dataValues,
          backgroundColor:isDonut?['#B9F36C','#77B94B','#E8B45D','#7196D1','#9B8BC7']:chartType==='bar'?'rgba(185,243,108,.78)':gradient,
          borderColor:isDonut?['#B9F36C','#77B94B','#E8B45D','#7196D1','#9B8BC7']:'#B9F36C',
          borderWidth:isDonut?0:2, borderRadius:chartType==='bar'?8:0, borderSkipped:false,
          fill:chartType==='line', tension:.38, pointRadius:chartType==='line'?3:0, pointHoverRadius:6,
          pointBackgroundColor:'#D9F7B2', pointBorderColor:'#1b291b', pointBorderWidth:2, hoverOffset:8 }] },
        options: { responsive:true, maintainAspectRatio:false, interaction:{intersect:false,mode:'index'},
          plugins: { legend:{display:isDonut,position:'bottom',labels:{usePointStyle:true,pointStyle:'circle',padding:20,color:getComputedStyle(document.body).color,font:{family:'Inter, sans-serif',size:11}}},
            tooltip:{backgroundColor:'#111b14',titleColor:'#dff5c6',bodyColor:'#f4f7ef',padding:13,cornerRadius:10,displayColors:true,
              callbacks:{label:c=>` ${c.label || 'Faturamento'}: ${numeroFinanceiro(c.parsed?.y ?? c.parsed).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}`}} },
          scales:isDonut?{}:{x:{grid:{display:false},ticks:{color:'#879488',font:{size:10}},border:{display:false}},y:{beginAtZero:true,grid:{color:'rgba(130,150,130,.12)',drawTicks:false},ticks:{color:'#879488',padding:10,font:{size:10},callback:v=>Number(v).toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:1})},border:{display:false}}},
          elements:{line:{capBezierPoints:true}}
        }
      });
    }

    async function salvarDespesaExtra() {
      if (!exigirAdmin()) return;
      const tipo = getEl('despesa-tipo').value;
      const descricao = getEl('despesa-descricao').value.trim();
      const valor = numeroFinanceiro(getEl('despesa-valor').value);
      if (!descricao || !Number.isFinite(valor) || valor <= 0) return alert('Preencha a descrição e informe um valor maior que zero.');
      const { error } = await db.from('despesas_extras').insert([{ tipo, descricao, valor: Math.abs(valor) }]);
      if (error) return alert('Não foi possível salvar o lançamento: ' + error.message);
      fecharModais();
      getEl('despesa-descricao').value = '';
      getEl('despesa-valor').value = '';
      await carregarDespesasExtras();
      await atualizarFinanceiro();
      gerarDiagnosticoFinanceiroIA();
    }

    // --- EQUIPE ---

    function renderizarEquipe() {
      atualizarIndicadoresInterface();
      const divPendentes = document.getElementById('lista-solicitacoes-pendentes');
      const divAtivos = document.getElementById('lista-equipe-ativos');

      const pendentes = usuariosList.filter(u => u.status === 'pendente');
      const ativos = usuariosList.filter(u => u.status !== 'pendente');

      if (pendentes.length === 0) {
        divPendentes.innerHTML = '<p style="font-size:0.8rem; color:var(--color-text-muted);">Nenhuma solicitação de cadastro pendente.</p>';
      } else {
        divPendentes.innerHTML = pendentes.map(u => `
          <div class="user-row" style="border-left: 3px solid var(--color-alert-warning);">
            <div class="user-info-text">
              <span class="user-name-title">${escapeHtml(u.nome)}</span>
              <span class="user-email-sub">${escapeHtml(u.email)}</span>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-sm" onclick="aprovarUsuario('${u.id}')">Aprovar</button>
              <button class="btn btn-danger btn-sm" onclick="rejeitarUsuario('${u.id}')">Rejeitar</button>
            </div>
          </div>
        `).join('');
      }

      divAtivos.innerHTML = ativos.map(u => `
        <div class="user-row">
          <div class="user-info-text">
            <span class="user-name-title">${escapeHtml(u.nome)} ${(u.is_owner || u.email === EMAIL_ADMIN_ME) ? '⭐ (Dono)' : ''}</span>
            <span class="user-email-sub">${escapeHtml(u.email)} • <strong>${u.cargo}</strong></span>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="btn btn-secondary btn-sm" onclick="abrirModalRedefinirSenhaUsuario('${u.id}')" title="Redefinir Senha">🔑 Senha</button>
            <span class="badge-role" style="${u.status === 'bloqueado' ? 'background:rgba(229,57,53,0.2); color:#E53935;' : ''}">
              ${u.status === 'ativo' ? 'Ativo' : 'Bloqueado'}
            </span>
            ${!(u.is_owner || u.email === EMAIL_ADMIN_ME) ? `
              <button class="btn ${u.status === 'ativo' ? 'btn-danger' : 'btn-secondary'} btn-sm" onclick="alternarStatusUsuario('${u.id}', '${u.status}')">
                ${u.status === 'ativo' ? '🚫 Bloquear' : '✅ Desbloquear'}
              </button>
            ` : ''}
          </div>
        </div>
      `).join('');
      const reqEl=document.getElementById('lista-solicitacoes-exclusao');
      if(reqEl) reqEl.innerHTML=solicitacoesExclusao.length ? solicitacoesExclusao.map(r=>`<div class="request-row"><div><strong>${escapeHtml(r.nome)}</strong><small>${escapeHtml(r.email)} · ${new Date(r.created_at).toLocaleDateString('pt-BR')}</small></div><div style="display:flex;gap:6px"><button class="btn btn-primary btn-sm" onclick="decidirExclusaoConta('${r.id}',true)">Aprovar</button><button class="btn btn-secondary btn-sm" onclick="decidirExclusaoConta('${r.id}',false)">Recusar</button></div></div>`).join('') : '<p style="font-size:10px;color:var(--muted)">Nenhuma solicitação de exclusão pendente.</p>';
    }

    async function aprovarUsuario(id) {
      if (!exigirAdmin()) return;
      const { error } = await db.from('perfis_usuarios').update({ status: 'ativo' }).eq('id', id);
      if (error) return alert('Não foi possível aprovar o usuário: ' + error.message);
      await carregarUsuarios();
      renderizarEquipe();
    }

    async function rejeitarUsuario(id) {
      if (!exigirAdmin()) return;
      if (!confirm('Deseja rejeitar e remover esta solicitação?')) return;
      try {
        const result = await hendUserAdminCall({action:'delete_profile',profile_id:id});
        if (!result.ok) return alert(result.error || 'Não foi possível remover o perfil.');
        await carregarUsuarios(); renderizarEquipe();
      } catch(e) { alert(e.message); }
    }

    async function alternarStatusUsuario(id, statusAtual) {
      if (!exigirAdmin()) return;
      const novoStatus = statusAtual === 'ativo' ? 'bloqueado' : 'ativo';
      const { error } = await db.from('perfis_usuarios').update({ status: novoStatus }).eq('id', id);
      if (error) {
        return alert('Erro ao alterar status do colaborador.');
      }
      alert(`Status do usuário alterado para: ${novoStatus.toUpperCase()}`);
      await carregarUsuarios();
      renderizarEquipe();
    }

    function abrirModalRedefinirSenhaUsuario(id) {
      if (!exigirAdmin()) return;
      const usuario = usuariosList.find(u => u.id === id);
      document.getElementById('reset-user-id').value = id;
      document.getElementById('reset-user-nome').value = usuario?.nome || 'Colaborador';
      document.getElementById('reset-nova-senha-adm').value = '';
      document.getElementById('modal-alterar-senha-adm').classList.add('active');
    }

    async function salvarNovaSenhaUsuarioAdm() {
      if (!exigirAdmin()) return;
      const id = document.getElementById('reset-user-id').value;
      const novaSenha = document.getElementById('reset-nova-senha-adm').value;
      if (!novaSenha || novaSenha.length < 8) return alert('Digite uma nova senha com pelo menos 8 caracteres.');
      try {
        const result = await hendUserAdminCall({action:'reset_password',profile_id:id,password:novaSenha});
        if (!result.ok) return alert(result.error || 'Não foi possível redefinir a senha.');
        alert(result.message || 'Senha atualizada.');
        fecharModais(); await carregarUsuarios(); renderizarEquipe();
      } catch(e) { alert(e.message); }
    }

    async function salvarNovoUsuario() {
      if (!exigirAdmin()) return;
      const nome = document.getElementById('usr-nome').value.trim();
      const email = document.getElementById('usr-email').value.trim().toLowerCase();
      const senha = document.getElementById('usr-senha').value;
      const cargo = document.getElementById('usr-cargo').value;
      if (!nome || !email) return alert('Preencha o nome e o e-mail do colaborador.');
      if (senha.length < 8) return alert('A senha inicial deve ter pelo menos 8 caracteres.');
      try {
        const result = await hendUserAdminCall({action:'create_user',nome,email,password:senha,cargo});
        if (!result.ok) return alert(result.error || 'Não foi possível criar a conta.');
        fecharModais(); document.getElementById('usr-nome').value=''; document.getElementById('usr-email').value=''; document.getElementById('usr-senha').value='';
        await carregarUsuarios(); renderizarEquipe(); alert(result.message || 'Usuário criado com sucesso.');
      } catch(e) { alert(e.message); }
    }

    function compactarFotoProduto(file) {
      return new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error('Falha ao ler a imagem.'));
        reader.onload=()=>{
          const img=new Image();
          img.onerror=()=>reject(new Error('Formato de imagem inválido.'));
          img.onload=()=>{
            const largura=1080, altura=1070;
            const escala=Math.max(largura/img.naturalWidth, altura/img.naturalHeight);
            const larguraRender=img.naturalWidth*escala;
            const alturaRender=img.naturalHeight*escala;
            const x=(largura-larguraRender)/2;
            const y=(altura-alturaRender)/2;
            const canvas=document.createElement('canvas');
            canvas.width=largura;
            canvas.height=altura;
            const contexto=canvas.getContext('2d');
            if(!contexto) return reject(new Error('Não foi possível preparar a imagem.'));
            contexto.imageSmoothingEnabled=true;
            contexto.imageSmoothingQuality='high';
            contexto.drawImage(img,x,y,larguraRender,alturaRender);
            const webp=canvas.toDataURL('image/webp',.84);
            // Navegadores sem suporte a WebP retornam PNG mesmo quando solicitado.
            resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg',.84));
          };
          img.src=reader.result;
        };
        reader.readAsDataURL(file);
      });
    }
    function previewFotoProduto(event) {
      const file=event.target.files?.[0]; if(!file) return;
      if(!file.type.startsWith('image/')) { event.target.value=''; return alert('Selecione uma imagem válida.'); }
      if(file.size>50*1024*1024) { event.target.value=''; return alert('A imagem deve ter no máximo 50 MB.'); }
      const preview=document.getElementById('prod-imagem-preview');
      preview.src=URL.createObjectURL(file); preview.classList.add('visible');
    }
    function removerFotoProduto() { fotoProdutoAtual=null; const input=document.getElementById('prod-imagem'); if(input)input.value=''; const preview=document.getElementById('prod-imagem-preview'); if(preview){preview.src='';preview.classList.remove('visible');} }

    function abrirModalConta() {
      if(!usuarioAtual) return;
      fecharModais();
      document.getElementById('conta-nome').value=usuarioAtual.nome||'';
      document.getElementById('conta-email').value=usuarioAtual.email||'';
      document.getElementById('conta-senha').value='';
      document.getElementById('conta-senha-confirm').value='';
      document.getElementById('modal-conta').classList.add('active');
    }
    async function salvarInformacoesConta() {
      if(!usuarioAtual) return;
      const nome=document.getElementById('conta-nome').value.trim();
      const email=document.getElementById('conta-email').value.trim().toLowerCase();
      const senha=document.getElementById('conta-senha').value;
      const confirmacao=document.getElementById('conta-senha-confirm').value;
      if(!nome||!email) return alert('Informe seu nome e e-mail.');
      if(senha && senha.length<8) return alert('A nova senha deve ter pelo menos 8 caracteres.');
      if(senha!==confirmacao) return alert('A confirmação da senha não corresponde.');
      const authUpdates={};
      if(email!==usuarioAtual.email) authUpdates.email=email;
      if(senha) authUpdates.password=senha;
      if(Object.keys(authUpdates).length){
        const {error:authError}=await db.auth.updateUser(authUpdates);
        if(authError) return alert('Não foi possível atualizar os dados de acesso: '+authError.message);
      }
      const {error}=await db.from('perfis_usuarios').update({nome,email}).eq('id',usuarioAtual.id);
      if(error) return alert('O acesso foi atualizado, mas o perfil não pôde ser sincronizado: '+error.message);
      usuarioAtual={...usuarioAtual,nome,email};
      ['current-user-name','user-name-side','welcome-name'].forEach(id=>{const el=getEl(id);if(el)el.textContent=nome;});
      fecharModais(); alert('Informações da conta atualizadas. Seu histórico foi mantido.');
    }
    async function solicitarExclusaoConta() {
      if(!usuarioAtual) return;
      if(usuarioAtual.is_owner || usuarioAtual.email===EMAIL_ADMIN_ME) return alert('A conta principal do administrador não pode solicitar exclusão por este fluxo.');
      if(!confirm('Enviar ao administrador uma solicitação para excluir sua conta? Ela só será removida após aprovação.')) return;
      const {data:existente,error:consultaErro}=await db.from('solicitacoes_exclusao').select('id').eq('user_id',usuarioAtual.id).eq('status','pendente').maybeSingle();
      if(consultaErro) return alert('Não foi possível verificar solicitações. Aplique a atualização SQL do projeto.');
      if(existente) return alert('Você já possui uma solicitação aguardando análise.');
      const {error}=await db.from('solicitacoes_exclusao').insert([{user_id:usuarioAtual.id,nome:usuarioAtual.nome,email:usuarioAtual.email,status:'pendente'}]);
      if(error) return alert('Não foi possível enviar a solicitação: '+error.message);
      fecharModais(); alert('Solicitação enviada ao administrador. Você poderá continuar usando a conta até a decisão.');
    }
    async function carregarSolicitacoesExclusao() {
      const {data,error}=await db.from('solicitacoes_exclusao').select('*').eq('status','pendente').order('created_at',{ascending:true});
      if(error) { console.warn('Solicitações de exclusão indisponíveis. Aplique o SQL de atualização.',error); solicitacoesExclusao=[]; }
      else solicitacoesExclusao=data||[];
    }
    async function decidirExclusaoConta(id,aprovar) {
      if(!exigirAdmin()) return;
      const pedido=solicitacoesExclusao.find(x=>x.id===id); if(!pedido) return;
      if(aprovar) {
        if(!confirm(`Excluir o perfil de ${pedido.nome}? As vendas e registros históricos não serão apagados.`)) return;
        try {
          await hendUserAdminCall({action:'delete_profile',profile_id:pedido.user_id});
        } catch(e) { return alert('Não foi possível excluir o perfil: '+e.message); }
      }
      const {error}=await db.from('solicitacoes_exclusao').update({status:aprovar?'aprovada':'recusada',reviewed_at:new Date().toISOString()}).eq('id',id);
      if(error) return alert('A conta foi tratada, mas não foi possível atualizar a solicitação: '+error.message);
      await carregarUsuarios(); await carregarSolicitacoesExclusao(); renderizarEquipe();
    }


    // HEND_BACKUP_DAILY_V1 — cópia local diária às 22h (horário do aparelho).
    const HEND_BACKUP_DB = 'hend_drinks_backup_store_v1';
    const HEND_BACKUP_STORE = 'backups';
    const HEND_BACKUP_TABLES = ['produtos', 'vendas', 'despesas_extras', 'perfis_usuarios', 'solicitacoes_exclusao'];

    function dataLocalBackup(date = new Date()) {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + d;
    }
    function nomeArquivoBackup(dateKey, hora) {
      return 'HEND_DRINKS_BACKUP_' + dateKey + (hora ? '_' + hora : '') + '.zip';
    }
    function abrirBancoBackup() {
      return new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) return reject(new Error('Este navegador não oferece armazenamento local para backups.'));
        const request = indexedDB.open(HEND_BACKUP_DB, 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(HEND_BACKUP_STORE)) {
            database.createObjectStore(HEND_BACKUP_STORE, { keyPath: 'dateKey' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento de backup.'));
      });
    }
    async function guardarBackupLocal(registro) {
      const database = await abrirBancoBackup();
      try {
        await new Promise((resolve, reject) => {
          const tx = database.transaction(HEND_BACKUP_STORE, 'readwrite');
          tx.objectStore(HEND_BACKUP_STORE).put(registro);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error || new Error('Falha ao salvar backup no aparelho.'));
          tx.onabort = () => reject(tx.error || new Error('Salvamento do backup cancelado.'));
        });
      } finally { database.close(); }
    }
    async function obterBackupLocal(dateKey) {
      const database = await abrirBancoBackup();
      try {
        return await new Promise((resolve, reject) => {
          const request = database.transaction(HEND_BACKUP_STORE, 'readonly').objectStore(HEND_BACKUP_STORE).get(dateKey);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error || new Error('Não foi possível consultar os backups.'));
        });
      } finally { database.close(); }
    }
    async function obterBackupMaisRecente() {
      const database = await abrirBancoBackup();
      try {
        const registros = await new Promise((resolve, reject) => {
          const request = database.transaction(HEND_BACKUP_STORE, 'readonly').objectStore(HEND_BACKUP_STORE).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || new Error('Não foi possível listar os backups.'));
        });
        return registros.sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)))[0] || null;
      } finally { database.close(); }
    }
    async function buscarTabelaCompletaBackup(nomeTabela) {
      const linhas = [];
      const tamanhoPagina = 1000;
      for (let inicio = 0; ; inicio += tamanhoPagina) {
        const resposta = await db.from(nomeTabela).select('*').range(inicio, inicio + tamanhoPagina - 1);
        if (resposta.error) throw new Error('Falha ao copiar ' + nomeTabela + ': ' + resposta.error.message);
        const lote = resposta.data || [];
        linhas.push(...lote);
        if (lote.length < tamanhoPagina) break;
      }
      if (nomeTabela === 'perfis_usuarios') {
        return linhas.map(({ senha, ...perfilSemSenha }) => perfilSemSenha);
      }
      return linhas;
    }
    function escaparCsvBackup(valor) {
      const texto = valor === null || valor === undefined ? '' :
        (typeof valor === 'object' ? JSON.stringify(valor) : String(valor));
      return '"' + texto.replace(/"/g, '""') + '"';
    }
    function montarCsvVendasBackup(vendasBackup) {
      const cabecalho = ['id', 'data_hora', 'vendedor_id', 'vendedor_nome', 'total', 'comissao_total', 'forma_pagamento', 'itens'];
      const linhas = [cabecalho.map(escaparCsvBackup).join(';')];
      vendasBackup.forEach(v => linhas.push([
        v.id, v.created_at, v.vendedor_id, v.vendedor_nome, v.total,
        v.comissao_total, v.forma_pagamento, v.itens
      ].map(escaparCsvBackup).join(';')));
      return '\uFEFF' + linhas.join('\r\n');
    }
    async function montarArquivoBackupZip() {
      if (typeof JSZip === 'undefined') throw new Error('O módulo de compactação não carregou. Verifique a conexão e tente novamente.');
      const dados = {};
      for (const tabela of HEND_BACKUP_TABLES) dados[tabela] = await buscarTabelaCompletaBackup(tabela);

      const agora = new Date();
      const dateKey = dataLocalBackup(agora);
      const hora = String(agora.getHours()).padStart(2, '0') + String(agora.getMinutes()).padStart(2, '0');
      const zip = new JSZip();
      zip.file('LEIA-ME.txt',
        'HEND DRINKS — BACKUP DE DADOS\n' +
        'Gerado em: ' + agora.toLocaleString('pt-BR') + '\n\n' +
        'Este arquivo contém os registros das tabelas do sistema em JSON e um CSV de vendas.\n' +
        'Por segurança, senhas de usuários não são incluídas.\n' +
        'As imagens dos produtos permanecem no Storage do Supabase; este backup preserva os endereços das imagens, não os arquivos de imagem.\n' +
        'Guarde uma cópia deste ZIP fora do aparelho. A cópia local do navegador pode ser perdida ao limpar os dados do Chrome.\n'
      );
      const pasta = zip.folder('dados');
      Object.entries(dados).forEach(([tabela, linhas]) => {
        pasta.file(tabela + '.json', JSON.stringify(linhas, null, 2));
      });
      zip.file('vendas.csv', montarCsvVendasBackup(dados.vendas || []));
      zip.file('dados/configuracoes_locais.json', JSON.stringify({ historico_meta_estoque: (() => { try { return JSON.parse(localStorage.getItem(CHAVE_META_ESTOQUE) || '{}'); } catch (_) { return {}; } })() }, null, 2));
      zip.file('manifesto.json', JSON.stringify({
        sistema: 'Hend Drinks',
        versao_backup: 1,
        gerado_em: agora.toISOString(),
        data_local: dateKey,
        horario_local: hora,
        tabelas: Object.fromEntries(Object.entries(dados).map(([nome, linhas]) => [nome, linhas.length])),
        observacoes: ['Senhas excluídas.', 'Imagens preservadas por URL; arquivos de imagem não incorporados.']
      }, null, 2));
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      return { blob, dateKey, hora, fileName: nomeArquivoBackup(dateKey, hora), counts: Object.fromEntries(Object.entries(dados).map(([nome, linhas]) => [nome, linhas.length])) };
    }
    function atualizarPainelBackup(mensagem) {
      const status = document.getElementById('hend-backup-status');
      const botao = document.getElementById('btn-backup-baixar');
      if (status && mensagem) status.textContent = mensagem;
      if (botao) botao.disabled = !window.hendUltimoBackupDisponivel;
    }
    function baixarBlobBackup(registro, nomeAlternativo) {
      const url = URL.createObjectURL(registro.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = nomeAlternativo || registro.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    async function carregarStatusBackup() {
      try {
        const ultimo = await obterBackupMaisRecente();
        window.hendUltimoBackupDisponivel = ultimo;
        if (ultimo) {
          const quando = new Date(ultimo.createdAt).toLocaleString('pt-BR');
          atualizarPainelBackup('Último backup guardado neste aparelho: ' + ultimo.dateKey + ' às ' + quando.split(' ')[1] + '. ' +
            Object.entries(ultimo.counts || {}).map(([nome, qtd]) => nome + ': ' + qtd).join(' · '));
        } else {
          atualizarPainelBackup('Ainda não há backup guardado neste aparelho. O primeiro automático será preparado após as 22h.');
        }
      } catch (erro) {
        atualizarPainelBackup('Armazenamento local indisponível: ' + erro.message);
      }
    }
    async function executarBackupDiarioSeNecessario() {
      if (!usuarioAtual || usuarioAtual.cargo !== 'ADM') return;
      const agora = new Date();
      if (agora.getHours() < 22) return;
      const hoje = dataLocalBackup(agora);
      const existente = await obterBackupLocal(hoje);
      if (existente && Number(String(existente.hora || '0000').slice(0, 2)) >= 22) return;
      atualizarPainelBackup('Preparando o backup diário das 22h… mantenha o aplicativo aberto.');
      const resultado = await montarArquivoBackupZip();
      const registro = { dateKey: resultado.dateKey, hora: resultado.hora, fileName: resultado.fileName, blob: resultado.blob, counts: resultado.counts, source: 'automatico', createdAt: new Date().toISOString() };
      await guardarBackupLocal(registro);
      window.hendUltimoBackupDisponivel = registro;
      atualizarPainelBackup('Backup diário de hoje criado e guardado neste aparelho. Toque em “Baixar último backup” para salvar o ZIP também na pasta Downloads.');
    }
    async function iniciarRotinaBackupDiario() {
      if (!usuarioAtual || usuarioAtual.cargo !== 'ADM') return;
      await carregarStatusBackup();
      try { await executarBackupDiarioSeNecessario(); }
      catch (erro) { atualizarPainelBackup('Não foi possível criar o backup automático: ' + erro.message); }
      if (window.hendBackupTimer) clearInterval(window.hendBackupTimer);
      window.hendBackupTimer = setInterval(async () => {
        if (document.visibilityState !== 'visible') return;
        try { await executarBackupDiarioSeNecessario(); }
        catch (erro) { console.error('Backup diário Hend Drinks:', erro); atualizarPainelBackup('Falha ao criar backup: ' + erro.message); }
      }, 60000);
      document.addEventListener('visibilitychange', async () => {
        if (document.visibilityState === 'visible') {
          try { await executarBackupDiarioSeNecessario(); }
          catch (erro) { console.error('Backup diário Hend Drinks:', erro); }
        }
      });
    }
    async function gerarBackupManual() {
      if (!exigirAdmin()) return;
      const hoje = dataLocalBackup();
      const anterior = await obterBackupLocal(hoje).catch(() => null);
      if (anterior && !confirm('Já existe um backup de hoje neste aparelho. Deseja substituir a cópia local de hoje por uma versão atualizada? Os arquivos ZIP que você já baixou não serão alterados.')) return;
      const botao = document.getElementById('btn-backup-agora');
      if (botao) { botao.disabled = true; botao.textContent = 'Preparando backup…'; }
      try {
        const resultado = await montarArquivoBackupZip();
        const registro = { dateKey: resultado.dateKey, hora: resultado.hora, fileName: resultado.fileName, blob: resultado.blob, counts: resultado.counts, createdAt: new Date().toISOString() };
        await guardarBackupLocal(registro);
        window.hendUltimoBackupDisponivel = registro;
        atualizarPainelBackup('Backup atualizado e guardado neste aparelho. Você já pode baixar o arquivo ZIP.');
        baixarBlobBackup(registro);
      } catch (erro) {
        alert('Não foi possível gerar o backup: ' + erro.message);
        atualizarPainelBackup('Falha no backup: ' + erro.message);
      } finally {
        if (botao) { botao.disabled = false; botao.textContent = '＋ Gerar backup agora'; }
      }
    }
    async function baixarUltimoBackup() {
      if (!exigirAdmin()) return;
      try {
        const registro = window.hendUltimoBackupDisponivel || await obterBackupMaisRecente();
        if (!registro) return alert('Ainda não existe backup salvo neste aparelho. Gere um primeiro backup.');
        const escolha = confirm('OK: baixar com o nome padrão e a data. Cancelar: baixar uma cópia com horário no nome.\n\nO Chrome controla arquivos repetidos e pode acrescentar “(1)” ao nome; o site não pode substituir diretamente um arquivo da pasta Downloads.');
        const nome = escolha ? registro.fileName : nomeArquivoBackup(registro.dateKey, String(registro.hora || '0000') + '_COPIA');
        baixarBlobBackup(registro, nome);
      } catch (erro) { alert('Não foi possível acessar o backup: ' + erro.message); }
    }


    // --- MODAIS GERAIS ---

    function fecharModais() {
      document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('active'));
    }

    function abrirModalProduto() {
      if (!exigirAdmin()) return;
      document.getElementById('modal-produto-titulo').innerText = 'Cadastrar Produto';
      document.getElementById('prod-id').value = '';
      document.getElementById('prod-nome').value = '';
      document.getElementById('prod-custo').value = '';
      document.getElementById('prod-preco').value = '';
      document.getElementById('prod-comissao').value = '';
      document.getElementById('prod-qtd').value = '';
      fotoProdutoAtual = null;
      document.getElementById('prod-imagem').value = '';
      const preview = document.getElementById('prod-imagem-preview'); preview.src=''; preview.classList.remove('visible');
      document.getElementById('modal-produto').classList.add('active');
    }

    function abrirModalNovoUsuario() {
      if (!exigirAdmin()) return;
      document.getElementById('modal-usuario').classList.add('active');
    }

    function abrirModalDespesaExtra() {
      if (!exigirAdmin()) return;
      document.getElementById('modal-despesa').classList.add('active');
    }

    function abrirConfiguracoes() {
      document.getElementById('modal-configuracoes').classList.add('active');
    }
  

    // Busca em tempo real nos catálogos.
    document.addEventListener('input', event => {
      if (event.target?.id === 'busca-produtos-pdv') renderizarVendas();
      if (event.target?.id === 'busca-estoque') renderizarEstoque();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') fecharModais();
    });
    document.addEventListener('click', event => {
      const overlay = event.target;
      if (overlay?.classList?.contains('modal-overlay') && overlay.id !== 'auth-modal') fecharModais();
    });

  
    async function hendUserAdminCall(payload) {
      const {data,error}=await db.auth.getSession();
      const token=data?.session?.access_token;
      if(error||!token) throw new Error('Sua sessão expirou. Entre novamente.');
      const response=await fetch(SUPABASE_URL+'/functions/v1/hend-user-admin',{
        method:'POST',
        headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY,Authorization:'Bearer '+token},
        body:JSON.stringify(payload)
      });
      const result=await response.json().catch(()=>({error:'Resposta inválida do servidor.'}));
      if(!response.ok) throw new Error(result.error||'Falha ao processar a conta.');
      return result;
    }
    // --- CAMALEO: chat operacional ---
    let camaleoHistory = [];
    let camaleoPendingAction = null;
    let camaleoImageData = null;
    function toggleCamaleo() {
      const panel = document.getElementById('camaleo-panel');
      if (!panel) return;
      panel.classList.toggle('open');
      if (panel.classList.contains('open')) setTimeout(()=>document.getElementById('camaleo-input')?.focus(),80);
    }
    function camaleoAddMessage(role, text, error=false) {
      const list = document.getElementById('camaleo-messages');
      const item = document.createElement('div');
      item.className = 'camaleo-msg ' + role + (error?' error':'');
      item.textContent = String(text || '');
      list.appendChild(item);
      list.scrollTop = list.scrollHeight;
    }
    function camaleoQuick(text) {
      document.getElementById('camaleo-input').value = text;
      camaleoSend();
    }
    function camaleoCompressImage(file) {
      return new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error('Não consegui ler a imagem.'));
        reader.onload=()=>{
          const img=new Image();
          img.onerror=()=>reject(new Error('Imagem inválida.'));
          img.onload=()=>{
            const scale=Math.min(1,1200/Math.max(img.width,img.height));
            const canvas=document.createElement('canvas');
            canvas.width=Math.max(1,Math.round(img.width*scale));
            canvas.height=Math.max(1,Math.round(img.height*scale));
            canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
            resolve(canvas.toDataURL('image/jpeg',.78));
          };
          img.src=reader.result;
        };
        reader.readAsDataURL(file);
      });
    }
    async function camaleoSelectImage(event) {
      const file=event.target.files?.[0];
      if(!file) return;
      if(!file.type.startsWith('image/')) { event.target.value=''; return alert('Escolha uma imagem válida.'); }
      if(file.size>15*1024*1024) { event.target.value=''; return alert('A imagem deve ter até 15 MB.'); }
      try {
        camaleoImageData=await camaleoCompressImage(file);
        document.getElementById('camaleo-image-name').textContent='Imagem anexada: '+file.name;
        document.getElementById('camaleo-attachment').style.display='block';
        document.getElementById('camaleo-attachment').textContent='Imagem pronta para análise e possível cadastro.';
      } catch(e) { alert(e.message); }
    }
    function camaleoActionLabel(action) {
      if(action.type==='create_product') return 'Cadastrar produto: '+(action.nome||'Novo produto');
      if(action.type==='update_product') return 'Atualizar produto: '+(action.nome||'Produto existente');
      if(action.type==='adjust_stock') return 'Ajustar estoque de '+(action.nome||'produto existente')+': '+action.quantidade+' unidade(s)';
      if(action.type==='create_sale') return 'Registrar venda com '+(action.itens||[]).length+' item(ns)';
      return 'Confirmar ação';
    }
    function camaleoShowProposal(action) {
      camaleoPendingAction=action;
      const slot=document.getElementById('camaleo-proposal-slot');
      slot.innerHTML='';
      const card=document.createElement('div'); card.className='camaleo-proposal';
      const title=document.createElement('strong'); title.textContent='Ação preparada — precisa da sua confirmação';
      const detail=document.createElement('div'); detail.textContent=camaleoActionLabel(action);
      const details=document.createElement('pre'); details.style.whiteSpace='pre-wrap'; details.style.fontSize='10px'; details.style.opacity='.8'; details.textContent=JSON.stringify(action,(k,v)=>k==='imagem_data_url'?'[imagem anexada]':v,2);
      const actions=document.createElement('div'); actions.className='camaleo-proposal-actions';
      const yes=document.createElement('button'); yes.className='camaleo-confirm'; yes.textContent='Confirmar e executar'; yes.onclick=camaleoConfirmAction;
      const no=document.createElement('button'); no.className='camaleo-cancel'; no.textContent='Cancelar'; no.onclick=()=>{camaleoPendingAction=null;slot.innerHTML='';camaleoAddMessage('assistant','Tudo bem. Não alterei nada no aplicativo.');};
      actions.append(yes,no); card.append(title,detail,details,actions); slot.appendChild(card);
    }
    async function camaleoCall(payload) {
      const {data,error}=await db.auth.getSession();
      const token=data?.session?.access_token;
      if(error||!token) throw new Error('Sua sessão expirou. Entre novamente no Hend Drinks.');
      const response=await fetch(SUPABASE_URL+'/functions/v1/hend-ai-assistant',{
        method:'POST',
        headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY,Authorization:'Bearer '+token},
        body:JSON.stringify(payload)
      });
      const result=await response.json().catch(()=>({error:'Resposta inválida do servidor.'}));
      if(!response.ok) throw new Error(result.error||'Falha ao falar com o Camaleo.');
      return result;
    }
    async function camaleoSend() {
      const input=document.getElementById('camaleo-input');
      const message=input.value.trim();
      if(!message&&!camaleoImageData) return;
      if(!usuarioAtual) return camaleoAddMessage('assistant','Entre no sistema para conversar comigo.',true);
      input.value='';
      camaleoAddMessage('user',message || 'Analise esta imagem e me ajude a cadastrar o produto.');
      const loading=document.createElement('div'); loading.className='camaleo-msg assistant camaleo-loading'; loading.textContent='Camaleo está analisando...';
      const list=document.getElementById('camaleo-messages'); list.appendChild(loading); list.scrollTop=list.scrollHeight;
      document.getElementById('camaleo-send').disabled=true;
      try {
        const result=await camaleoCall({mode:'chat',message,image_data_url:camaleoImageData,history:camaleoHistory.slice(-8)});
        loading.remove();
        camaleoAddMessage('assistant',result.reply||'Não consegui preparar uma resposta.');
        camaleoHistory.push({role:'user',content:message || '[imagem enviada]'});
        camaleoHistory.push({role:'assistant',content:result.reply||''});
        camaleoHistory=camaleoHistory.slice(-12);
        if(result.action) camaleoShowProposal(result.action);
        if(result.image_description) camaleoAddMessage('assistant','Identificação visual: '+result.image_description);
        if (result.action) {
          camaleoImageData=null;
          document.getElementById('camaleo-image').value='';
          document.getElementById('camaleo-image-name').textContent='Fotos de produtos';
          document.getElementById('camaleo-attachment').style.display='none';
        }
      } catch(e) {
        loading.remove();
        camaleoAddMessage('assistant',e.message,true);
      } finally { document.getElementById('camaleo-send').disabled=false; }
    }
    async function camaleoConfirmAction() {
      if(!camaleoPendingAction) return;
      const action=camaleoPendingAction;
      const buttons=document.querySelectorAll('#camaleo-proposal-slot button');
      buttons.forEach(b=>b.disabled=true);
      camaleoAddMessage('assistant','Executando a ação confirmada...');
      try {
        const result=await camaleoCall({mode:'execute',action});
        camaleoAddMessage('assistant',result.message||'Ação concluída.');
        camaleoPendingAction=null;
        document.getElementById('camaleo-proposal-slot').innerHTML='';
        if(typeof carregarProdutos==='function') await carregarProdutos();
        if(typeof carregarVendas==='function') await carregarVendas();
        if(typeof renderizarVendas==='function') renderizarVendas();
        if(typeof renderizarEstoque==='function') renderizarEstoque();
        if(typeof atualizarFinanceiro==='function') atualizarFinanceiro();
        if(typeof renderizarHistoricoVendas==='function') renderizarHistoricoVendas();
        if(typeof renderizarRelatorioVendedores==='function') renderizarRelatorioVendedores();
        if(typeof gerarDiagnosticoEstoqueIA==='function') gerarDiagnosticoEstoqueIA();
        if(typeof gerarDiagnosticoFinanceiroIA==='function') gerarDiagnosticoFinanceiroIA();
      } catch(e) {
        camaleoAddMessage('assistant',e.message,true);
        buttons.forEach(b=>b.disabled=false);
      }
    }

    // ============================================================
    // CAMALEO | VOZ: reconhecimento de fala do navegador
    // Transcreve para o campo; o usuário revisa e envia manualmente.
    // ============================================================
    let camaleoRecognition = null;
    let camaleoListening = false;

    function camaleoToggleVoice() {
      const button = document.getElementById('camaleo-mic');
      const input = document.getElementById('camaleo-input');
      const language = document.getElementById('camaleo-voice-language');
      const API = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!API) {
        camaleoAddMessage('assistant', 'Este navegador não oferece reconhecimento de voz. Tente no Chrome ou Edge atualizado.', true);
        return;
      }
      if (camaleoListening && camaleoRecognition) { camaleoRecognition.stop(); return; }
      const recognition = new API();
      camaleoRecognition = recognition;
      recognition.lang = language?.value || 'pt-BR';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      let finalText = '';
      const baseText = input.value.trim();
      recognition.onstart = () => {
        camaleoListening = true;
        button?.classList.add('is-listening');
        button?.setAttribute('aria-label', 'Parar gravação');
        button?.setAttribute('aria-pressed', 'true');
        if (button) button.title = 'Parar gravação';
      };
      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const value = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalText += value;
          else interim += value;
        }
        const recognized = (finalText + (interim ? ' ' + interim : '')).trim();
        input.value = [baseText, recognized].filter(Boolean).join(baseText ? ' ' : '');
      };
      recognition.onerror = (event) => {
        const errors = {
          'not-allowed': 'Permita o acesso ao microfone nas configurações do navegador.',
          'no-speech': 'Não detectei fala. Tente novamente.',
          'network': 'O serviço de reconhecimento de voz está indisponível no momento.',
          'language-not-supported': 'Este idioma não é suportado pelo navegador.'
        };
        camaleoAddMessage('assistant', errors[event.error] || 'Falha no reconhecimento de voz: ' + event.error, true);
      };
      recognition.onend = () => {
        camaleoListening = false;
        camaleoRecognition = null;
        button?.classList.remove('is-listening');
        button?.setAttribute('aria-label', 'Falar com Camaleo');
        button?.setAttribute('aria-pressed', 'false');
        if (button) button.title = 'Falar com Camaleo';
        if (finalText.trim()) input.focus();
      };
      try { recognition.start(); }
      catch (_) {
        camaleoListening = false;
        camaleoRecognition = null;
        camaleoAddMessage('assistant', 'Não consegui iniciar o microfone. Tente novamente.', true);
      }
    }

    function camaleoStopVoice() {
      if (camaleoRecognition && camaleoListening) camaleoRecognition.stop();
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) camaleoStopVoice();
    });

    function camaleoUpdateVisibility() {
      const launcher=document.getElementById('camaleo-launcher');
      if(launcher) launcher.style.display=usuarioAtual?'flex':'none';
      if(!usuarioAtual) document.getElementById('camaleo-panel')?.classList.remove('open');
    }

