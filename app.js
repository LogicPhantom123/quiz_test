let quizData = null;
let currentQuestionIndex = 0;
let userAnswers = [];
let timeLeft = 0;
let timerInterval = null;
let questionTimes = [];
let lastQuestionTimestamp = null;

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

class Question {
  constructor(id, text, options, correctIndex) {
    this.id = id;
    this.text = text;
    this.options = options;
    this.correctIndex = correctIndex;
  }

  render(selectedIndex = null) {
    const container = document.createElement('div');
    container.classList.add('question');

    const questionText = document.createElement('h2');
    questionText.textContent = this.text;
    container.appendChild(questionText);

    const optionsList = document.createElement('ul');

    this.options.forEach((option, index) => {
      const li = document.createElement('li');

      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'answer';
      input.value = index;

      if (selectedIndex === index) {
        input.checked = true;
      }

      label.appendChild(input);
      label.appendChild(document.createTextNode(option));
      li.appendChild(label);
      optionsList.appendChild(li);
    });

    container.appendChild(optionsList);

    return container;
  }
}

async function loadQuizData() {
  try {
    const response = await fetch('data/questions.json');
    if (!response.ok) {
      throw new Error('Ошибка загрузки файла');
    }

    quizData = await response.json();

    shuffleArray(quizData.questions);

    quizData.questions.forEach(q => {
      const correctAnswer = q.options[q.correctIndex];
      shuffleArray(q.options);
      q.correctIndex = q.options.indexOf(correctAnswer);
    });

    const resumed = loadProgress();

    if (!resumed) {
      userAnswers = new Array(quizData.questions.length).fill(null);
      currentQuestionIndex = 0;
      timeLeft = quizData.timeLimitSec;
      questionTimes = new Array(quizData.questions.length).fill(0);
    }

    lastQuestionTimestamp = Date.now();
    renderQuestion(currentQuestionIndex);
    renderNavigation();
    startTimer();
  } catch (error) {
    console.error('Произошла ошибка при загрузке данных:', error);
  }
}

function renderQuestion(index) {
  // сохраняем время на предыдущем вопросе
  if (lastQuestionTimestamp !== null) {
    const now = Date.now();
    const timeSpent = Math.floor((now - lastQuestionTimestamp) / 1000);
    questionTimes[currentQuestionIndex] += timeSpent;
  }
  lastQuestionTimestamp = Date.now();

  const quizContainer = document.getElementById('quiz-container');
  quizContainer.innerHTML = '';

  const timerElement = document.createElement('div');
  timerElement.id = 'timer';
  quizContainer.appendChild(timerElement);
  updateTimerDisplay();

  const questionData = quizData.questions[index];
  const question = new Question(
    questionData.id,
    questionData.text,
    questionData.options,
    questionData.correctIndex
  );

  const questionElement = question.render(userAnswers[index]);
  quizContainer.appendChild(questionElement);
}

function saveSelectedAnswer() {
  const selected = document.querySelector('input[name="answer"]:checked');
  if (selected) {
    userAnswers[currentQuestionIndex] = parseInt(selected.value);
    saveProgress();
  }
}

function renderNavigation() {
  const navContainer = document.createElement('div');
  navContainer.classList.add('navigation');

  if (currentQuestionIndex > 0) {
    const backBtn = document.createElement('button');
    backBtn.textContent = 'Назад';
    backBtn.onclick = () => {
      saveSelectedAnswer();
      currentQuestionIndex--;
      renderQuestion(currentQuestionIndex);
      renderNavigation();
    };
    navContainer.appendChild(backBtn);
  }

  if (currentQuestionIndex < quizData.questions.length - 1) {
    const nextBtn = document.createElement('button');
    nextBtn.textContent = 'Далее';
    nextBtn.onclick = () => {
      saveSelectedAnswer();
      currentQuestionIndex++;
      renderQuestion(currentQuestionIndex);
      renderNavigation();
    };
    navContainer.appendChild(nextBtn);
  } else {
    const finishBtn = document.createElement('button');
    finishBtn.textContent = 'Завершить';
    finishBtn.onclick = () => {
      saveSelectedAnswer();
      clearProgress();
      showResults();
    };
    navContainer.appendChild(finishBtn);
  }

  document.getElementById('quiz-container').appendChild(navContainer);
}

function showResults() {
  if (timerInterval) clearInterval(timerInterval);

  if (lastQuestionTimestamp !== null) {
    const now = Date.now();
    const timeSpent = Math.floor((now - lastQuestionTimestamp) / 1000);
    questionTimes[currentQuestionIndex] += timeSpent;
  }

  clearProgress();

  const quizContainer = document.getElementById('quiz-container');
  quizContainer.innerHTML = '';

  let correctCount = 0;

  quizData.questions.forEach((question, index) => {
    if (userAnswers[index] === question.correctIndex) {
      correctCount++;
    }
  });

  const total = quizData.questions.length;
  const percent = Math.round((correctCount / total) * 100);
  const passed = percent >= quizData.passThreshold * 100;

  const result = document.createElement('div');
  result.innerHTML = `
    <h2>Результат</h2>
    <p>Правильных ответов: ${correctCount} из ${total}</p>
    <p>Процент: ${percent}%</p>
    <p>${passed ? '✅ Тест пройден' : '❌ Тест не пройден'}</p>
    <button id="review-btn">Посмотреть ответы</button>
  `;
  quizContainer.appendChild(result);

  // 👇 Добавим аналитику
  const analytics = document.createElement('div');
  analytics.innerHTML = `<h3>⏱️ Время на вопросы:</h3><ul>
    ${questionTimes.map((t, i) => `<li>Вопрос ${i + 1}: ${t} сек</li>`).join('')}
  </ul>`;
  quizContainer.appendChild(analytics);

  document.getElementById('review-btn').onclick = showReview;
}

function showReview() {
  const quizContainer = document.getElementById('quiz-container');
  quizContainer.innerHTML = '<h2>Ваши ответы</h2>';

  quizData.questions.forEach((q, index) => {
    const question = document.createElement('div');
    question.classList.add('review-question');

    question.innerHTML = `
      <p><strong>${index + 1}. ${q.text}</strong></p>
      <ul>
        ${q.options
          .map((option, i) => {
            const selected = userAnswers[index] === i;
            const correct = q.correctIndex === i;

            let style = '';
            if (correct) style = 'style="color: green;"';
            else if (selected && !correct) style = 'style="color: red;"';

            return `<li ${style}>${option} ${
              correct ? '(правильный)' : selected ? '(ваш выбор)' : ''
            }</li>`;
          })
          .join('')}
      </ul>
    `;

    quizContainer.appendChild(question);
  });
}

function startTimer() {
  updateTimerDisplay();

  timerInterval = setInterval(() => {
    timeLeft--;
    updateTimerDisplay();
    saveProgress();

    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      saveSelectedAnswer();
      clearProgress();
      showResults();
    }
  }, 1000);
}

function updateTimerDisplay() {
  const timerElement = document.getElementById('timer');
  if (timerElement) {
    const minutes = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const seconds = (timeLeft % 60).toString().padStart(2, '0');
    timerElement.textContent = `⏳ Время: ${minutes}:${seconds}`;
  }
}

function saveProgress() {
  const progress = {
    currentQuestionIndex,
    userAnswers,
    timeLeft,
    questionTimes
  };
  localStorage.setItem('quizProgress', JSON.stringify(progress));
}

function loadProgress() {
  const saved = localStorage.getItem('quizProgress');
  if (saved) {
    try {
      const data = JSON.parse(saved);
      if (data.userAnswers && Array.isArray(data.userAnswers)) {
        currentQuestionIndex = data.currentQuestionIndex || 0;
        userAnswers = data.userAnswers;
        timeLeft = data.timeLeft || quizData.timeLimitSec;
        questionTimes = data.questionTimes || new Array(quizData.questions.length).fill(0);
        return true;
      }
    } catch (e) {
      console.error('Ошибка при загрузке прогресса', e);
    }
  }
  return false;
}

function clearProgress() {
  localStorage.removeItem('quizProgress');
}

loadQuizData();
