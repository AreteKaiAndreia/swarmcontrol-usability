"""BROWSER-001–006: public study host; no participant data is sent to Python."""
import json
from pathlib import Path

import streamlit as st
from scripts.models import restore_models

ROOT = Path(__file__).resolve().parent
st.set_page_config(page_title="SwarmControl · Usability study", page_icon="◈", layout="wide",
                   initial_sidebar_state="collapsed")
st.markdown("""<style>
[data-testid="stHeader"],[data-testid="stAppHeader"],[data-testid="stToolbar"]{display:none}
.block-container{padding:0!important;max-width:none!important}
[data-testid="stMainBlockContainer"]{padding:0!important}
[data-testid="stMainBlockContainer"]>[data-testid="stVerticalBlock"]{gap:0!important}
[data-testid="stMain"]{overflow-x:hidden}
</style>""", unsafe_allow_html=True)


@st.cache_resource
def assets(manifest_text: str):
    # Read-only public models, never session data. Streaming reconstruction is
    # repeated after an ephemeral hosting disk is replaced.
    return restore_models(ROOT)


try:
    catalog = assets((ROOT / "model_parts/manifest.json").read_text())
    speech = json.loads((ROOT / "static/speech/manifest.json").read_text())
    protocol = json.loads((ROOT / "protocol.json").read_text())
    study = st.components.v2.component(
        "swarmcontrol_study",
        html='<div id="swarm-study"></div>',
        css=(ROOT / "frontend/study.css").read_text(),
        js=(ROOT / "frontend/study.bundle.js").read_text(),
    )
    study(key="swarmcontrol-study-v1", data={"protocol": protocol, "models": catalog, "speech": speech},
          height="content")
except (OSError, ValueError) as exc:
    st.error("The study assets could not be loaded. Your browser checkpoint has not been changed.")
    st.caption("Deployment check: include the frontend bundle, protocol, model manifest and model parts.")
    # Errors describe public application assets only; participant content never
    # reaches this process.
    st.code(str(exc))
