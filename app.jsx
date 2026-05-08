import React, { useState, useEffect } from 'react';
import { User, FileText, CheckCircle, XCircle, Download, ArrowRight, ArrowLeft, LogOut, Clock, AlertTriangle, FolderCheck, BookOpen, Zap, ZapOff } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, onSnapshot } from 'firebase/firestore';

// Configuración y conexión a la Base de Datos en la nube
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- CARGA DINÁMICA DE DATOS ---
const INITIAL_TEST_DATA = {}; // Se llenará dinámicamente

export default function App() {
    const [testData, setTestData] = useState(INITIAL_TEST_DATA);
    const [loading, setLoading] = useState(true);
    const [currentUser, setCurrentUser] = useState(() => localStorage.getItem('gpds_currentUser') || null);
    const [currentView, setCurrentView] = useState(() => localStorage.getItem('gpds_currentUser') ? 'dashboard' : 'login'); // login, dashboard, test, results, folder
    const [activeTestId, setActiveTestId] = useState(null);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [userAnswers, setUserAnswers] = useState({});
    const [instantFeedback, setInstantFeedback] = useState(false);

    // Nuevo estado para controlar la sesión de la base de datos
    const [firebaseUser, setFirebaseUser] = useState(null);

    // Estado para las estadísticas (se sincroniza con la Base de Datos)
    const [userStats, setUserStats] = useState({
        history: [],
        failedQuestions: [],
        passedQuestions: []
    });

    // Inicializar Autenticación en la nube (Anónima y transparente)
    useEffect(() => {
        const initAuth = async () => {
            try {
                if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                    await signInWithCustomToken(auth, __initial_auth_token);
                } else {
                    await signInAnonymously(auth);
                }
            } catch (error) {
                console.error("Error conectando al sistema de cuentas:", error);
            }
        };
        initAuth();

        const unsubscribe = onAuthStateChanged(auth, setFirebaseUser);
        return () => unsubscribe();
    }, []);

    // Cargar datos al iniciar sesión desde la Base de Datos en lugar de LocalStorage
    useEffect(() => {
        if (!firebaseUser || !currentUser) return;

        // Ruta segura en la base de datos para el usuario seleccionado
        // Guardamos los datos por perfil en una colección global para que no se pierdan si cambia el ID anónimo o el dispositivo
        const docRef = doc(db, 'app_profiles', currentUser);

        // Escuchar cambios en tiempo real
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
            if (docSnap.exists()) {
                setUserStats(docSnap.data());
            } else {
                setUserStats({ history: [], failedQuestions: [], passedQuestions: [] });
            }
        }, (error) => {
            console.error("Error al cargar los datos del usuario:", error);
        });

        return () => unsubscribe();
    }, [firebaseUser, currentUser]);

    // Función auxiliar para obtener el test actual (puede ser el de errores)
    const getActiveTest = () => {
        if (activeTestId === 'errores') {
            return {
                id: "error-test",
                name: "Test de Preguntas Falladas",
                questions: userStats.failedQuestions
            };
        }
        return testData[activeTestId];
    };

    // Formatea la fecha actual
    const getFormattedDateString = () => {
        const d = new Date();
        const pad = (n) => n.toString().padStart(2, '0');
        return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
    };

    const handleLogin = (user) => {
        setCurrentUser(user);
        setCurrentView('dashboard');
        localStorage.setItem('gpds_currentUser', user);
    };

    const handleLogout = () => {
        setCurrentUser(null);
        setCurrentView('login');
        localStorage.removeItem('gpds_currentUser');
    };

    const startTest = (testId) => {
        setActiveTestId(testId);
        setCurrentQuestionIndex(0);
        setUserAnswers({});
        setCurrentView('test');
    };

    const handleAnswerSelect = (optionIndex) => {
        setUserAnswers({
            ...userAnswers,
            [currentQuestionIndex]: optionIndex
        });
    };

    const finishTest = () => {
        const test = getActiveTest();
        let score = 0;

        // Clonamos los arrays actuales para no mutar el estado directamente
        let newFailed = [...userStats.failedQuestions];
        let newPassed = [...userStats.passedQuestions];

        // Procesamos cada pregunta del test
        test.questions.forEach((q, idx) => {
            const isCorrect = userAnswers[idx] === q.correct;
            if (isCorrect) score++;

            const isAlreadyFailed = newFailed.some(fq => fq.q === q.q);

            if (isCorrect) {
                // Si la acertó y antes la había fallado, la sacamos de errores y la metemos a superados
                if (isAlreadyFailed) {
                    newFailed = newFailed.filter(fq => fq.q !== q.q);
                    if (!newPassed.some(pq => pq.q === q.q)) {
                        newPassed.push(q);
                    }
                }
            } else {
                // Si la falló, la añadimos a errores (si no estaba ya)
                if (!isAlreadyFailed) {
                    newFailed.push(q);
                }
                // Si la falló ahora pero la tenía como "superada" antes, la sacamos de superados
                newPassed = newPassed.filter(pq => pq.q !== q.q);
            }
        });

        // Crear el registro de historial
        const newHistoryItem = {
            testName: test.name,
            score: score,
            total: test.questions.length,
            date: new Date().toLocaleString()
        };

        // Actualizar el estado con el nuevo histórico
        const updatedStats = {
            history: [newHistoryItem, ...userStats.history].slice(0, 50), // Mantenemos las últimas 50
            failedQuestions: newFailed,
            passedQuestions: newPassed
        };

        // Guardar los datos en la Base de Datos en la nube
        if (firebaseUser && currentUser) {
            const docRef = doc(db, 'app_profiles', currentUser);
            setDoc(docRef, updatedStats).catch(err => console.error("Error guardando progreso:", err));
        }

        setCurrentView('results');
    };

    const downloadResults = (format) => {
        const test = getActiveTest();
        const dateString = getFormattedDateString();
        const fileName = `TEST_${test.id.toUpperCase()}_${dateString}.${format}`;
        let content = "";
        let correctCount = 0;

        test.questions.forEach((q, idx) => {
            if (userAnswers[idx] === q.correct) correctCount++;
        });

        if (format === 'txt') {
            content = `--- RESULTADOS DEL TEST ---\n`;
            content += `Usuario: ${currentUser.toUpperCase()}\n`;
            content += `Test: ${test.name}\n`;
            content += `Fecha de finalización: ${new Date().toLocaleString()}\n`;
            content += `Puntuación Obtenida: ${correctCount} / ${test.questions.length}\n\n`;
            content += `--- DETALLE DE PREGUNTAS ---\n\n`;

            test.questions.forEach((q, idx) => {
                content += `Pregunta ${idx + 1}: ${q.q}\n`;
                content += `Tu respuesta: ${userAnswers[idx] !== undefined ? q.options[userAnswers[idx]] : 'No respondida'}\n`;
                content += `Respuesta Correcta: ${q.options[q.correct]}\n`;
                content += `Resultado: ${userAnswers[idx] === q.correct ? '✅ CORRECTA' : '❌ INCORRECTA'}\n\n`;
            });
        } else if (format === 'json') {
            const resultObj = {
                usuario: currentUser,
                testId: test.id,
                testNombre: test.name,
                fecha: new Date().toISOString(),
                puntuacion: `${correctCount}/${test.questions.length}`,
                detalles: test.questions.map((q, idx) => ({
                    pregunta: q.q,
                    opciones: q.options,
                    tuRespuesta: userAnswers[idx] !== undefined ? q.options[userAnswers[idx]] : null,
                    esCorrecta: userAnswers[idx] === q.correct,
                    respuestaCorrecta: q.options[q.correct]
                }))
            };
            content = JSON.stringify(resultObj, null, 2);
        }

        const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    // --- VISTAS ---

    const renderLogin = () => (
        <div className="flex flex-col items-center justify-center min-h-[80vh]">
            <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center border border-gray-100">
                <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <User className="text-blue-600 w-10 h-10" />
                </div>
                <h1 className="text-3xl font-bold text-gray-800 mb-2">Plataforma de Tests</h1>
                <p className="text-gray-500 mb-8">Selecciona tu usuario para comenzar</p>

                <div className="space-y-4">
                    <button
                        onClick={() => handleLogin('Rubén')}
                        className="w-full py-3 px-4 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-xl font-semibold transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
                    >
                        Entrar como Rubén
                    </button>
                    <button
                        onClick={() => handleLogin('Aarón')}
                        className="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white rounded-xl font-semibold transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
                    >
                        Entrar como Aarón
                    </button>
                    <button
                        onClick={() => handleLogin('Invitado')}
                        className="w-full py-3 px-4 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white rounded-xl font-semibold transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
                    >
                        Entrar como Invitado
                    </button>
                </div>
            </div>
        </div>
    );

    const renderDashboard = () => (
        <div className="max-w-4xl mx-auto py-8 px-4">
            {/* Header Info */}
            <div className="flex flex-col md:flex-row justify-between items-center mb-8 bg-white p-5 rounded-2xl shadow-sm border border-gray-100 gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center text-blue-700 font-bold text-xl">
                        {currentUser[0]}
                    </div>
                    <div>
                        <h2 className="font-bold text-gray-800 text-xl">Hola, {currentUser}</h2>
                        <p className="text-sm text-gray-500">¿Qué repasamos hoy?</p>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 rounded-xl transition-colors font-medium"
                    >
                        <LogOut className="w-4 h-4" /> Salir
                    </button>
                </div>
            </div>

            {/* Área de Repaso Inteligente (NUEVO) */}
            {(userStats.failedQuestions.length > 0 || userStats.passedQuestions.length > 0) && (
                <div className="mb-10">
                    <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <BookOpen className="w-5 h-5 text-indigo-500" /> Área de Repaso Inteligente
                    </h3>
                    <div className="grid md:grid-cols-2 gap-4">

                        {userStats.failedQuestions.length > 0 && (
                            <div className="bg-red-50 border border-red-100 p-5 rounded-2xl flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <AlertTriangle className="text-red-500 w-5 h-5" />
                                        <h4 className="font-bold text-red-800">Preguntas Falladas</h4>
                                    </div>
                                    <p className="text-sm text-red-600 mb-4">Tienes <strong>{userStats.failedQuestions.length}</strong> preguntas pendientes por dominar.</p>
                                </div>
                                <button
                                    onClick={() => startTest('errores')}
                                    className="w-full py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold transition-colors shadow-sm"
                                >
                                    Hacer Test de Errores
                                </button>
                            </div>
                        )}

                        {userStats.passedQuestions.length > 0 && (
                            <div className="bg-green-50 border border-green-100 p-5 rounded-2xl flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <FolderCheck className="text-green-600 w-5 h-5" />
                                        <h4 className="font-bold text-green-800">Carpeta de Superados</h4>
                                    </div>
                                    <p className="text-sm text-green-700 mb-4">Has dominado <strong>{userStats.passedQuestions.length}</strong> preguntas que antes fallabas.</p>
                                </div>
                                <button
                                    onClick={() => setCurrentView('folder')}
                                    className="w-full py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold transition-colors shadow-sm"
                                >
                                    Ver Carpeta
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Tests Normales */}
            <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-500" /> Tests Disponibles
            </h3>
            <div className="grid md:grid-cols-2 gap-6 mb-12">
                {Object.entries(testData).map(([key, test]) => (
                    <div key={key} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-all hover:-translate-y-1">
                        <div className="flex items-start justify-between mb-4">
                            <div className="p-3 bg-blue-50 rounded-xl">
                                <FileText className="text-blue-600 w-6 h-6" />
                            </div>
                            <span className="bg-gray-100 text-gray-600 text-xs font-bold px-3 py-1 rounded-full">
                                {test.questions.length} Preguntas
                            </span>
                        </div>
                        <h4 className="font-bold text-lg text-gray-800 mb-2">{test.name}</h4>
                        <p className="text-sm text-gray-500 mb-6">ID del documento: {test.id}</p>
                        <button
                            onClick={() => startTest(key)}
                            className="w-full py-2.5 bg-gray-50 hover:bg-blue-600 hover:text-white text-gray-700 rounded-xl font-semibold transition-colors border border-gray-200 hover:border-blue-600"
                        >
                            Iniciar Test
                        </button>
                    </div>
                ))}
            </div>

            {/* Historial ahora utiliza los datos persistentes */}
            {userStats.history.length > 0 && (
                <div className="mb-12">
                    <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Clock className="w-5 h-5 text-gray-500" /> Tu Historial
                    </h3>
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        {userStats.history.map((item, idx) => (
                            <div key={idx} className="flex justify-between items-center p-4 border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                                <div>
                                    <p className="font-semibold text-gray-800">{item.testName}</p>
                                    <p className="text-xs text-gray-500">{item.date}</p>
                                </div>
                                <div className="text-right">
                                    <div className={`px-3 py-1 rounded-full font-bold text-sm inline-block ${item.score >= item.total / 2 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                        }`}>
                                        {item.score} / {item.total}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );

    const renderFolder = () => (
        <div className="max-w-4xl mx-auto py-8 px-4">
            <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-3">
                    <FolderCheck className="w-8 h-8 text-green-500" />
                    Carpeta de Superados
                </h2>
                <button
                    onClick={() => setCurrentView('dashboard')}
                    className="px-4 py-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 font-medium text-gray-700 transition-colors"
                >
                    Volver al Inicio
                </button>
            </div>

            <p className="text-gray-600 mb-6 bg-green-50 p-4 rounded-xl border border-green-100">
                ¡Enhorabuena! Aquí se guardan las preguntas que fallaste en el pasado pero que ya has logrado responder correctamente en el "Test de Errores".
            </p>

            <div className="space-y-4">
                {userStats.passedQuestions.map((q, idx) => (
                    <div key={idx} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                        <h4 className="font-semibold text-gray-800 mb-3">{idx + 1}. {q.q}</h4>
                        <div className="bg-green-50 p-3 rounded-lg border border-green-100">
                            <span className="text-xs font-bold text-green-700 uppercase tracking-wider block mb-1">Respuesta correcta:</span>
                            <span className="text-green-800">{q.options[q.correct]}</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );

    const renderTest = () => {
        const test = getActiveTest();
        const question = test.questions[currentQuestionIndex];
        const isLastQuestion = currentQuestionIndex === test.questions.length - 1;
        const hasAnswered = userAnswers[currentQuestionIndex] !== undefined;

        return (
            <div className="max-w-3xl mx-auto py-8 px-4 min-h-[80vh] flex flex-col">
                <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <h2 className="text-lg font-bold text-gray-600">{test.name}</h2>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setInstantFeedback(!instantFeedback)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${instantFeedback
                                    ? 'bg-yellow-100 text-yellow-700 border border-yellow-200'
                                    : 'bg-gray-100 text-gray-500 border border-gray-200 hover:bg-gray-200'
                                }`}
                            title="Mostrar respuesta correcta al instante"
                        >
                            {instantFeedback ? <Zap className="w-4 h-4 fill-current" /> : <ZapOff className="w-4 h-4" />}
                            <span className="hidden sm:inline">Modo Estudio</span>
                        </button>
                        <span className="bg-blue-100 text-blue-800 font-bold py-1 px-3 rounded-full text-sm whitespace-nowrap">
                            Pregunta {currentQuestionIndex + 1} de {test.questions.length}
                        </span>
                    </div>
                </div>

                <div className="w-full bg-gray-200 rounded-full h-2 mb-8">
                    <div
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${((currentQuestionIndex + 1) / test.questions.length) * 100}%` }}
                    ></div>
                </div>

                <div className="flex-1 bg-white p-6 md:p-10 rounded-2xl shadow-sm border border-gray-100 mb-6">
                    <h3 className="text-xl md:text-2xl font-semibold text-gray-800 mb-8 leading-relaxed">
                        {question.q}
                    </h3>

                    <div className="space-y-3">
                        {question.options.map((opt, idx) => {
                            const isSelected = userAnswers[currentQuestionIndex] === idx;
                            const isCorrectOption = question.correct === idx;

                            let btnClass = "border-gray-100 bg-white hover:border-gray-300 text-gray-700 hover:bg-gray-50";
                            let circleClass = "border-gray-300";

                            if (instantFeedback && hasAnswered) {
                                if (isCorrectOption) {
                                    btnClass = "border-green-500 bg-green-50 text-green-900";
                                    circleClass = "border-green-500 bg-green-500";
                                } else if (isSelected) {
                                    btnClass = "border-red-500 bg-red-50 text-red-900";
                                    circleClass = "border-red-500 bg-red-500";
                                } else {
                                    btnClass = "border-gray-100 bg-white opacity-50";
                                }
                            } else if (isSelected) {
                                btnClass = "border-blue-500 bg-blue-50 text-blue-900";
                                circleClass = "border-blue-500 bg-blue-500";
                            }

                            return (
                                <button
                                    key={idx}
                                    onClick={() => handleAnswerSelect(idx)}
                                    disabled={instantFeedback && hasAnswered}
                                    className={`w-full text-left p-4 rounded-xl border-2 transition-all duration-200 ${btnClass} ${instantFeedback && hasAnswered ? 'cursor-default' : ''
                                        }`}
                                >
                                    <div className="flex items-start">
                                        <div className={`w-6 h-6 rounded-full border-2 flex-shrink-0 mt-0.5 mr-3 flex items-center justify-center ${circleClass}`}>
                                            {(isSelected || (instantFeedback && hasAnswered && isCorrectOption)) && (
                                                <div className="w-2.5 h-2.5 bg-white rounded-full"></div>
                                            )}
                                        </div>
                                        <span className="leading-relaxed flex-1">{opt}</span>

                                        {instantFeedback && hasAnswered && isCorrectOption && (
                                            <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 ml-2" />
                                        )}
                                        {instantFeedback && hasAnswered && isSelected && !isCorrectOption && (
                                            <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 ml-2" />
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="flex justify-between items-center mt-auto">
                    <button
                        onClick={() => setCurrentQuestionIndex(Math.max(0, currentQuestionIndex - 1))}
                        disabled={currentQuestionIndex === 0}
                        className={`flex items-center gap-2 py-3 px-6 rounded-xl font-semibold transition-colors ${currentQuestionIndex === 0
                                ? 'text-gray-400 bg-gray-100 cursor-not-allowed'
                                : 'text-gray-700 bg-white border border-gray-200 hover:bg-gray-50'
                            }`}
                    >
                        <ArrowLeft className="w-5 h-5" /> Anterior
                    </button>

                    {!isLastQuestion ? (
                        <button
                            onClick={() => setCurrentQuestionIndex(Math.min(test.questions.length - 1, currentQuestionIndex + 1))}
                            className="flex items-center gap-2 py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors shadow-md"
                        >
                            Siguiente <ArrowRight className="w-5 h-5" />
                        </button>
                    ) : (
                        <button
                            onClick={finishTest}
                            className="flex items-center gap-2 py-3 px-8 bg-green-500 hover:bg-green-600 text-white rounded-xl font-bold transition-colors shadow-md transform hover:-translate-y-0.5"
                        >
                            Finalizar Test <CheckCircle className="w-5 h-5" />
                        </button>
                    )}
                </div>
            </div>
        );
    };

    const renderResults = () => {
        const test = getActiveTest();
        let correctCount = 0;

        const questionsWithResults = test.questions.map((q, idx) => {
            const userAnswer = userAnswers[idx];
            const isCorrect = userAnswer === q.correct;
            if (isCorrect) correctCount++;
            return { ...q, userAnswer, isCorrect };
        });

        const percentage = Math.round((correctCount / test.questions.length) * 100);
        const passed = percentage >= 50;

        return (
            <div className="max-w-4xl mx-auto py-8 px-4">
                <div className="bg-white rounded-3xl shadow-lg border border-gray-100 overflow-hidden mb-8">
                    <div className={`p-8 text-center text-white ${passed ? 'bg-gradient-to-br from-green-500 to-green-600' : 'bg-gradient-to-br from-red-500 to-red-600'}`}>
                        <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4 backdrop-blur-sm">
                            <span className="text-4xl font-black">{percentage}%</span>
                        </div>
                        <h2 className="text-3xl font-bold mb-2">
                            {passed ? '¡Buen trabajo, ' + currentUser + '!' : 'Hay que repasar un poco más, ' + currentUser}
                        </h2>
                        <p className="text-white/80 text-lg">
                            Has acertado {correctCount} de {test.questions.length} preguntas en "{test.name}"
                        </p>
                    </div>

                    <div className="p-8 bg-gray-50 flex flex-col md:flex-row gap-4 justify-center items-center">
                        <p className="text-gray-600 font-semibold mr-4">Guardar resultados como:</p>
                        <button
                            onClick={() => downloadResults('txt')}
                            className="flex items-center gap-2 py-2 px-6 bg-white border-2 border-blue-500 text-blue-600 hover:bg-blue-50 rounded-xl font-bold transition-all shadow-sm"
                        >
                            <Download className="w-5 h-5" /> Formato .TXT
                        </button>
                        <button
                            onClick={() => downloadResults('json')}
                            className="flex items-center gap-2 py-2 px-6 bg-white border-2 border-indigo-500 text-indigo-600 hover:bg-indigo-50 rounded-xl font-bold transition-all shadow-sm"
                        >
                            <Download className="w-5 h-5" /> Formato .JSON
                        </button>
                    </div>
                </div>

                <h3 className="text-2xl font-bold text-gray-800 mb-6">Revisión de respuestas</h3>

                <div className="space-y-6">
                    {questionsWithResults.map((q, idx) => (
                        <div key={idx} className={`p-6 rounded-2xl border ${q.isCorrect ? 'border-green-200 bg-green-50/30' : 'border-red-200 bg-red-50/30'}`}>
                            <div className="flex items-start gap-4 mb-4">
                                <div className="mt-1">
                                    {q.isCorrect ? (
                                        <CheckCircle className="w-6 h-6 text-green-500" />
                                    ) : (
                                        <XCircle className="w-6 h-6 text-red-500" />
                                    )}
                                </div>
                                <h4 className="font-semibold text-gray-800 text-lg">{idx + 1}. {q.q}</h4>
                            </div>

                            <div className="ml-10 space-y-2">
                                <div className="p-3 rounded-lg bg-white border border-gray-200 shadow-sm">
                                    <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">Tu respuesta:</span>
                                    <span className={q.isCorrect ? 'text-green-700' : 'text-red-700 line-through'}>
                                        {q.userAnswer !== undefined ? q.options[q.userAnswer] : 'No respondida'}
                                    </span>
                                </div>

                                {!q.isCorrect && (
                                    <div className="p-3 rounded-lg bg-red-50 border border-red-100 shadow-sm">
                                        <span className="text-xs font-bold text-red-600 uppercase tracking-wider block mb-1">Respuesta correcta:</span>
                                        <span className="text-red-800 font-medium">
                                            {q.options[q.correct]}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="mt-8 flex justify-center pb-12">
                    <button
                        onClick={() => setCurrentView('dashboard')}
                        className="py-3 px-8 bg-gray-800 hover:bg-gray-900 text-white rounded-xl font-bold transition-colors shadow-md"
                    >
                        Volver al Inicio
                    </button>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-[#f8fafc] font-sans text-gray-900">
            <header className="bg-white border-b border-gray-200 py-4 px-6 sticky top-0 z-10">
                <div className="max-w-6xl mx-auto flex justify-between items-center">
                    <div className="flex items-center gap-2" onClick={() => currentUser && setCurrentView('dashboard')} style={{ cursor: currentUser ? 'pointer' : 'default' }}>
                        <div className="bg-blue-600 p-1.5 rounded-lg">
                            <CheckCircle className="w-6 h-6 text-white" />
                        </div>
                        <span className="font-extrabold text-xl tracking-tight text-gray-800">Test<span className="text-blue-600">App</span></span>
                    </div>
                    {currentUser && currentView !== 'login' && (
                        <div className="text-sm font-medium text-gray-500">
                            Sesión activa: <span className="text-blue-600 font-bold">{currentUser}</span>
                        </div>
                    )}
                </div>
            </header>

            <main>
                {currentView === 'login' && renderLogin()}
                {currentView === 'dashboard' && renderDashboard()}
                {currentView === 'test' && renderTest()}
                {currentView === 'results' && renderResults()}
                {currentView === 'folder' && renderFolder()}
            </main>
        </div>
    );
}