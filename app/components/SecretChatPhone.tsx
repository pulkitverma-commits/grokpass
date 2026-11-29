'use client';

import { useState } from 'react';
import Icon from './Icon';

/** A small, interactive mobile Secret Chat preview for the marketing page. */
export default function SecretChatPhone() {
  const [revealed, setRevealed] = useState(false);
  const [privateMode, setPrivateMode] = useState(false);

  return (
    <div className="secret-phone-stage">
      <div className="secret-phone-glow" aria-hidden="true" />
      <div className="secret-phone" aria-label="Mobile Secret Chat preview">
        <div className="secret-phone-island" aria-hidden="true" />
        <div className="secret-phone-screen">
          <div className="secret-phone-status"><span>9:41</span><span>•••</span></div>
          <div className="secret-phone-head">
            <button type="button" aria-label="Back">‹</button>
            <div>
              <strong>Secret Chat</strong>
              <small>2 people · secure</small>
            </div>
            <button type="button" aria-label={privateMode ? 'Show messages' : 'Privacy screen'} onClick={() => setPrivateMode(mode => !mode)}>
              <Icon name="eye" size={16} />
            </button>
          </div>
          <div className="secret-phone-secure"><Icon name="lock" size={13} /> End-to-end encrypted <span>30s after reading</span></div>
          <div className={`secret-phone-messages${privateMode ? ' is-private' : ''}`}>
            <span className="secret-phone-meta">TODAY · INVITE LINK READY</span>
            <div className="secret-phone-bubble theirs">Can you send the vendor login?<small>0:24</small></div>
            <div className="secret-phone-bubble mine">Sent as a view-once file<small>0:30</small></div>
            <button type="button" className={`secret-phone-bubble theirs view-once${revealed ? ' is-revealed' : ''}`} onClick={() => { setRevealed(value => !value); setPrivateMode(false); }} aria-pressed={revealed}>
              {revealed ? 'Opened · 30 seconds remaining' : 'Tap to reveal'}
              <small>{revealed ? 'view-once file opened' : 'view once · blurred until tapped'}</small>
            </button>
          </div>
          <div className="secret-phone-burn"><Icon name="flame" size={13} />Burn chat</div>
          <div className="secret-phone-compose"><span>Message</span><button type="button" aria-label="Send"><Icon name="send" size={15} /></button></div>
          <span className="secret-phone-home" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
