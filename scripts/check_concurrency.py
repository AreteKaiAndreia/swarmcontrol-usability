"""BROWSER-006: run 10 real Streamlit WebSocket sessions without browser automation."""
import asyncio
import argparse
import json
import time
from urllib.parse import urlsplit
import websockets
from streamlit.proto.BackMsg_pb2 import BackMsg
from streamlit.proto.ForwardMsg_pb2 import ForwardMsg


async def session(index, base_url):
    started=time.perf_counter()
    parsed=urlsplit(base_url)
    if parsed.scheme not in {"http","https"} or not parsed.netloc or parsed.username or parsed.password:
        raise ValueError("Use an HTTP(S) study URL without embedded credentials.")
    origin=parsed.scheme+"://"+parsed.netloc
    socket_url=("wss" if parsed.scheme=="https" else "ws")+"://"+parsed.netloc+parsed.path.rstrip("/")+"/_stcore/stream"
    async with websockets.connect(socket_url,
                                  origin=origin,
                                  subprotocols=["streamlit"],max_size=20*1024*1024) as socket:
        request=BackMsg()
        request.rerun_script.context_info.timezone="America/Los_Angeles"
        request.rerun_script.context_info.locale="en-US"
        await socket.send(request.SerializeToString())
        session_id=None
        component=False
        total=0
        while True:
            raw=await asyncio.wait_for(socket.recv(),30)
            if not isinstance(raw,bytes):
                continue
            total+=len(raw)
            message=ForwardMsg()
            message.ParseFromString(raw)
            kind=message.WhichOneof("type")
            if kind=="new_session":
                session_id=message.new_session.initialize.session_id
            if kind=="delta" and message.delta.HasField("new_element"):
                element=message.delta.new_element
                if element.WhichOneof("type")=="exception":
                    raise RuntimeError(element.exception.message)
                if element.WhichOneof("type")=="bidi_component":
                    component=True
            if kind=="script_finished":
                assert component,"Study component was not sent"
                assert session_id,"Session ID was not established"
                return {"client":index,"session_id":session_id,
                        "seconds":round(time.perf_counter()-started,3),"bytes":total}


async def main(base_url):
    results=await asyncio.gather(*(session(i,base_url) for i in range(10)))
    assert len({r["session_id"] for r in results})==10
    print(json.dumps({"verified":"10 simultaneous Streamlit startup sessions",
                      "url":base_url,
                      "limitation":"Server/protocol startup only; not human sessions, client speech load or a sustained capacity guarantee.",
                      "sessions":results},indent=2))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url",default="http://127.0.0.1:8501")
    asyncio.run(main(parser.parse_args().url))
