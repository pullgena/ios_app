마을 모험 v0.2 호스팅 설치/업데이트
deploy 폴더 안의 파일들을 서버에 올리세요.
기존 v0.1 서버를 업데이트할 때는 먼저 종료하고 village.sqlite3 데이터베이스 및 WAL을 백업한 다음 새 server.py, web 폴더만 바꾸세요. 기존 DB는 삭제하지 마세요.
Python 3.10 이상: python server.py (기본 포트 8080, PORT 환경변수 사용 가능)
서버와 iOS, HTML을 모두 v0.2로 업데이트하세요. 설정에 같은 서버 주소 및 공유 키를 넣으세요.
