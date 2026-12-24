import { CircleHelp, ShieldCheck } from "lucide-react"
import { MeetingWorkspace } from "../components/MeetingWorkspace"

export default function Home() {
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <div className="flex items-center">
            <span className="brand">Суть</span>
            <span className="tagline">Итоги встреч</span>
          </div>
          <button className="quiet" popoverTarget="help"><CircleHelp />Как это работает</button>
          <div id="help" className="popup help" popover="auto">
            <strong>Как подвести итоги</strong>
            <p>Вставьте текст встречи или выберите пример. Нажмите «Подвести итоги».</p>
            <p>Сверьте задачи с цитатами по кнопке с кавычками. Модель может ошибаться.</p>
            <p>Скопируйте результат или скачайте его в TXT, Markdown или JSON.</p>
          </div>
        </div>
      </header>
      <MeetingWorkspace />
      <footer>
        <div className="wrap flex gap-2"><ShieldCheck />Текст отправляется в DeepSeek для анализа. Не добавляйте конфиденциальные данные.</div>
      </footer>
    </>
  )
}
