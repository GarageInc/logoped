import { clinic } from './config';
import { useCompact } from './compact';
import { StaffList } from './StaffList';

export function CabinetPanel({
  onOpenCall,
  onOpenNannies,
}: {
  onOpenCall: () => void;
  onOpenNannies: () => void;
}) {
  const compact = useCompact();
  const doors = (
    <div className="home-cards">
      <article>
        <h3>Няня</h3>
        <p>
          Подберите человека по городу, району, возрасту ребёнка, графику и ставке. В списке пока примеры анкет, живые
          няни появятся после проверки.
        </p>
        <button type="button" className="xp-btn is-primary" onClick={onOpenNannies}>
          Найти няню
        </button>
      </article>
      <article>
        <h3>Логопед</h3>
        <p>Занятие идёт с живым логопедом по видеосвязи. Комнату открывает специалист и присылает ссылку.</p>
        <button type="button" className="xp-btn" onClick={onOpenCall}>
          Открыть созвон
        </button>
      </article>
    </div>
  );

  return (
    <div className="panel">
      <h2>{clinic.name}</h2>
      <p className="panel-role">Помощь мамам</p>
      {compact && doors}
      <p className="panel-lead">
        Сервис важен, потому что маме нужен живой человек рядом с ребёнком и на занятии. Мы сами логопеды и сами делаем
        эту платформу.
      </p>
      <ul className="why-list">
        <li>Нянь и логопедов проверяем сами, до того как человек попадает к семье. В поиске пока примеры анкет, живые появятся после проверки.</li>
        <li>Занятия ведут логопеды. На созвоне видно лицо, губы и язык. Занятие можно пройти из своего города.</li>
        <li>Платформу разрабатываем сами, поэтому созвон и поиск живут в одном кабинете.</li>
        <li>Поддержка тоже живая: можно написать человеку, а не ждать автоответ.</li>
      </ul>
      <p className="panel-lead">
        Примеры анкет и текущие районы нянь сейчас казанские. Запись к логопеду и поиск няни можно оставить с городом,
        который укажете в форме.
      </p>
      {!compact && doors}
      <h3>Проверенный персонал</h3>
      <StaffList />
    </div>
  );
}
