"""BROWSER-006: run 10 real Streamlit WebSocket sessions without browser automation."""
import asyncio
import json
import time
import websockets
from streamlit.proto.BackMsg_pb2 import BackMsg
from streamlit.proto.ForwardMsg_pb2 import ForwardMsg


async def session(index):
    started=time.perf_counter()
    async with websockets.connect("ws://127.0.0.1:8501/_stcore/stream",
                                  origin="http://127.0.0.1:8501",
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


async def main():
    results=await asyncio.gather(*(session(i) for i in range(10)))
    assert len({r["session_id"] for r in results})==10
    print(json.dumps({"verified":"10 simultaneous local Streamlit sessions",
                      "limitation":"This is local host/protocol load, not a Community Cloud capacity guarantee.",
                      "sessions":results},indent=2))


if __name__=="__main__":
    asyncio.run(main())
