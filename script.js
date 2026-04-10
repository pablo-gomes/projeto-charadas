// ================================================
//  ENIGMA.EXE — script.js
// ================================================

// ── Elementos HTML ──
const cardInner     = document.getElementById('card-inner')
const campoPergunta = document.getElementById('pergunta')
const campoResposta = document.getElementById('resposta')
const btnNova       = document.getElementById('btn-nova')
const btnAcertei    = document.getElementById('btn-acertei')
const btnErrei      = document.getElementById('btn-errei')
const btnRanking    = document.getElementById('btn-ranking')
const btnIniciar    = document.getElementById('btn-iniciar')
const btnLimpar     = document.getElementById('btn-limpar')
const nomeInput     = document.getElementById('nome-input')
const nomeModal     = document.getElementById('nome-modal')
const loadingOverlay= document.getElementById('loading-overlay')
const hudPts        = document.getElementById('hud-pts')
const hudTimer      = document.getElementById('hud-timer')
const hudStreak     = document.getElementById('hud-streak')
const hudProgresso  = document.getElementById('hud-progresso')
const timerBar      = document.getElementById('timer-bar')
const feedbackMsg   = document.getElementById('feedback-msg')
const rankingPanel  = document.getElementById('ranking-panel')
const rankingLista  = document.getElementById('ranking-lista')

// ── Estado do jogo ──
let jogador       = ''
let pontos        = 0
let streak        = 0
let timerInterval = null
let tempoRestante = 20
let cardFlipped   = false
let respondeu     = false
let perguntasContador = 0
let jogoFinalizado = false

const TEMPO_TOTAL   = 20
const MAX_PERGUNTAS = 10
const RANKING_KEY   = 'enigma_ranking'
const MAX_RANKING   = 10

// ── Inicialização ──
btnIniciar.addEventListener('click', iniciarJogo)
nomeInput.addEventListener('keydown', e => { if (e.key === 'Enter') iniciarJogo() })

function iniciarJogo() {
    const nome = nomeInput.value.trim()
    if (!nome) {
        nomeInput.style.borderColor = 'rgba(255, 68, 68, 0.6)'
        setTimeout(() => { nomeInput.style.borderColor = '' }, 1000)
        return
    }
    jogador = nome.toUpperCase()
    pontos = 0
    streak = 0
    perguntasContador = 0
    jogoFinalizado = false
    nomeModal.style.display = 'none'
    atualizarHUD()
    buscaCharada()
}

// ── Card flip ──
cardInner.addEventListener('click', flipCard)

function flipCard() {
    cardFlipped = !cardFlipped
    cardInner.classList.toggle('flipped')
}

// ── Feedback visual ──
function setFeedback(msg, tipo) {
    feedbackMsg.textContent = msg
    feedbackMsg.className   = tipo === 'ok' ? 'feedback-ok' : 'feedback-err'
    setTimeout(() => {
        feedbackMsg.textContent = ''
        feedbackMsg.className   = ''
    }, 2500)
}

function flashApp(tipo) {
    const app = document.getElementById('charadas-app')
    app.classList.remove('flash-ok', 'flash-err')
    void app.offsetWidth // reflow para reiniciar animação
    app.classList.add(tipo === 'ok' ? 'flash-ok' : 'flash-err')
    setTimeout(() => app.classList.remove('flash-ok', 'flash-err'), 450)
}

// ── Atualizar HUD ──
function atualizarHUD() {
    hudPts.textContent    = pontos
    hudStreak.textContent = streak
    hudProgresso.textContent = `${perguntasContador}/${MAX_PERGUNTAS}`

    if (streak >= 3) {
        hudStreak.className = 'hud-value warn'
    } else {
        hudStreak.className = 'hud-value'
    }
}

// ── Sistema de resposta ──
btnAcertei.addEventListener('click', () => responder(true))
btnErrei.addEventListener('click',   () => responder(false))

function responder(acertou) {
    if (respondeu) return
    respondeu = true
    clearInterval(timerInterval)

    if (acertou) {
        const bonus        = Math.max(1, Math.ceil(tempoRestante / 2))
        const multiplicador = Math.min(streak + 1, 5)
        const ganhou       = (10 + bonus) * multiplicador

        streak++
        pontos += ganhou

        const comboTxt = multiplicador > 1 ? `  [COMBO x${multiplicador}]` : ''
        setFeedback(`+${ganhou} PONTOS${comboTxt}`, 'ok')
        flashApp('ok')
    } else {
        streak = 0
        setFeedback('SEM PONTOS — CONTINUE TENTANDO', 'err')
        flashApp('err')
    }

    atualizarHUD()
    salvarRanking()
}

// ── Timer ──
function iniciarTimer() {
    clearInterval(timerInterval)
    tempoRestante = TEMPO_TOTAL

    timerBar.style.width      = '100%'
    timerBar.style.background = '#00d4ff'
    timerBar.style.boxShadow  = '0 0 10px rgba(0, 212, 255, 0.7)'
    hudTimer.textContent      = TEMPO_TOTAL
    hudTimer.className        = 'hud-value'

    timerInterval = setInterval(() => {
        tempoRestante--

        const pct = (tempoRestante / TEMPO_TOTAL) * 100
        timerBar.style.width = pct + '%'
        hudTimer.textContent = tempoRestante

        // Mudança de cor conforme urgência
        if (tempoRestante <= 5) {
            timerBar.style.background = '#ff4444'
            timerBar.style.boxShadow  = '0 0 10px rgba(255, 68, 68, 0.7)'
            hudTimer.className        = 'hud-value danger'
        } else if (tempoRestante <= 10) {
            timerBar.style.background = '#ffaa00'
            timerBar.style.boxShadow  = '0 0 10px rgba(255, 170, 0, 0.5)'
            hudTimer.className        = 'hud-value warn'
        }

        if (tempoRestante <= 0) {
            clearInterval(timerInterval)
            if (!respondeu) {
                setFeedback('TEMPO ESGOTADO — FIM DE JOGO', 'err')
                flashApp('err')
                atualizarHUD()
                finalizarPartida()
            }
        }
    }, 1000)
}

// ── Busca de charada na API ──
btnNova.addEventListener('click', buscaCharada)

async function buscaCharada() {
    if (jogoFinalizado) {
        nomeModal.style.display = 'flex'
        rankingPanel.style.display = 'none'
        btnRanking.textContent = 'RANKING'
        jogoFinalizado = false
        return
    }

    if (perguntasContador >= MAX_PERGUNTAS) {
        finalizarPartida()
        return
    }

    perguntasContador++
    atualizarHUD()
    loadingOverlay.style.display = 'flex'
    respondeu                    = false
    cardFlipped                  = false
    cardInner.classList.remove('flipped')

    clearInterval(timerInterval)

    try {
        const baseUrl   = 'https://api-charadas-three.vercel.app'
        const endPoint  = '/charadas/aleatoria'
        const respostaApi = await fetch(`${baseUrl}${endPoint}`)
        const dados       = await respostaApi.json()

        campoPergunta.textContent = dados.pergunta
        campoResposta.textContent = dados.resposta

        iniciarTimer()
    } catch (erro) {
        campoPergunta.textContent = 'Erro ao conectar com o servidor backend.'
        hudTimer.textContent      = '--'
        console.error('Erro na busca:', erro)
    } finally {
        loadingOverlay.style.display = 'none'
    }
}

// ── Finalização da Partida ──
function finalizarPartida() {
    respondeu = true
    jogoFinalizado = true
    clearInterval(timerInterval)
    salvarRanking()
    renderRanking()
    rankingPanel.style.display = 'block'
    btnRanking.textContent = 'FECHAR'
}

// ── Ranking (localStorage) ──
function carregarRanking() {
    try {
        return JSON.parse(localStorage.getItem(RANKING_KEY) || '[]')
    } catch {
        return []
    }
}

function salvarRanking() {
    if (!jogador || pontos === 0) return

    const ranking = carregarRanking()

    // Atualiza o registro do jogador atual se já existir
    const idx = ranking.findIndex(r => r.nome === jogador)
    if (idx !== -1) {
        if (pontos > ranking[idx].pontos) {
            ranking[idx].pontos = pontos
            ranking[idx].data   = new Date().toLocaleDateString('pt-BR')
        }
    } else {
        ranking.push({
            nome:   jogador,
            pontos: pontos,
            data:   new Date().toLocaleDateString('pt-BR')
        })
    }

    ranking.sort((a, b) => b.pontos - a.pontos)
    const top = ranking.slice(0, MAX_RANKING)

    try {
        localStorage.setItem(RANKING_KEY, JSON.stringify(top))
    } catch (e) {
        console.warn('localStorage indisponível:', e)
    }
}

function renderRanking() {
    const ranking = carregarRanking()

    if (ranking.length === 0) {
        rankingLista.innerHTML = `
            <div style="
                text-align: center;
                color: #2a5a6a;
                font-size: 11px;
                padding: 20px;
                letter-spacing: 3px;
            ">NENHUM REGISTRO ENCONTRADO</div>
        `
        return
    }

    const classes  = ['gold', 'silver', 'bronze']
    const posLabels = ['#01', '#02', '#03']

    rankingLista.innerHTML = ranking.map((r, i) => {
        const cls = classes[i] || 'other'
        const pos = i < 3 ? posLabels[i] : `#${String(i + 1).padStart(2, '0')}`

        return `
            <div class="rank-item">
                <span class="rank-pos ${cls}">${pos}</span>
                <span class="rank-name">${r.nome}</span>
                <span class="rank-date">${r.data}</span>
                <span class="rank-score">${r.pontos}</span>
            </div>
        `
    }).join('')
}

btnRanking.addEventListener('click', () => {
    const aberto = rankingPanel.style.display === 'block'
    if (!aberto) {
        salvarRanking()
        renderRanking()
        rankingPanel.style.display = 'block'
        btnRanking.textContent = 'FECHAR'
    } else {
        rankingPanel.style.display = 'none'
        btnRanking.textContent = 'RANKING'
    }
})

btnLimpar.addEventListener('click', () => {
    try { localStorage.removeItem(RANKING_KEY) } catch {}
    renderRanking()
})

// Salva ao sair da página
window.addEventListener('beforeunload', salvarRanking)