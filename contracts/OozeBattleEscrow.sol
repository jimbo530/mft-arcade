// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title OozeBattleEscrow — MfT PvP wager escrow (no admin, no arbiter)
/// @notice Two players stake equal MfT wagers. Both report the winner; agreement
///         pays the winner both stakes. Disagreement refunds each their stake.
///         If only one player reports within the timeout, their report stands.
///         Funds can never be stuck: unjoined games are cancelable, and after
///         REPORT_TIMEOUT either player may claim per the rules above.
///         There is no owner, no fee, no upgrade path — deployed once, runs forever.
interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

contract OozeBattleEscrow {
    IERC20 public immutable mft;
    uint256 public constant REPORT_TIMEOUT = 1 days;

    enum GameState { Open, Active, Settled }

    struct Game {
        address player1;
        address player2;
        uint256 wager;
        GameState state;
        uint256 startTime;
        address reportedWinner;
        address reportedBy;
        uint256 reportTime;
    }

    uint256 public nextGameId;
    mapping(uint256 => Game) internal games;

    event GameCreated(uint256 indexed gameId, address indexed player1, uint256 wager);
    event GameJoined(uint256 indexed gameId, address indexed player2);
    event WinnerReported(uint256 indexed gameId, address indexed by, address winner);
    event Settled(uint256 indexed gameId, address indexed winner, uint256 payout);
    event Refunded(uint256 indexed gameId, string reason);

    constructor(address _mft) {
        require(_mft != address(0), "mft=0");
        mft = IERC20(_mft);
    }

    function createGame(uint256 wager) external returns (uint256 gameId) {
        require(wager > 0, "wager=0");
        gameId = nextGameId++;
        require(mft.transferFrom(msg.sender, address(this), wager), "stake xfer");
        games[gameId] = Game(msg.sender, address(0), wager, GameState.Open, 0, address(0), address(0), 0);
        emit GameCreated(gameId, msg.sender, wager);
    }

    function joinGame(uint256 gameId) external {
        Game storage g = games[gameId];
        require(g.state == GameState.Open, "not open");
        require(msg.sender != g.player1, "self-join");
        require(mft.transferFrom(msg.sender, address(this), g.wager), "stake xfer");
        g.player2 = msg.sender;
        g.state = GameState.Active;
        g.startTime = block.timestamp;
        emit GameJoined(gameId, msg.sender);
    }

    /// @notice Either player reports the winner. Second report by the OTHER player
    ///         resolves: same winner -> payout; different winner -> refund both.
    function reportWinner(uint256 gameId, address winner) external {
        Game storage g = games[gameId];
        require(g.state == GameState.Active, "not active");
        require(msg.sender == g.player1 || msg.sender == g.player2, "not a player");
        require(winner == g.player1 || winner == g.player2, "bad winner");
        require(g.reportedBy != msg.sender, "already reported");

        if (g.reportedBy == address(0)) {
            g.reportedBy = msg.sender;
            g.reportedWinner = winner;
            g.reportTime = block.timestamp;
            emit WinnerReported(gameId, msg.sender, winner);
            return;
        }

        if (g.reportedWinner == winner) {
            _pay(g, gameId, winner, g.wager * 2);
        } else {
            _refund(g);
            emit Refunded(gameId, "disputed reports");
        }
    }

    /// @notice After REPORT_TIMEOUT: a lone report stands (pays reported winner);
    ///         if nobody reported an active game, both stakes are refunded.
    function claimTimeout(uint256 gameId) external {
        Game storage g = games[gameId];
        require(g.state == GameState.Active, "not active");
        require(msg.sender == g.player1 || msg.sender == g.player2, "not a player");
        require(block.timestamp >= g.startTime + REPORT_TIMEOUT, "too early");

        if (g.reportedBy != address(0) && block.timestamp >= g.reportTime + REPORT_TIMEOUT) {
            _pay(g, gameId, g.reportedWinner, g.wager * 2);
        } else if (g.reportedBy == address(0)) {
            _refund(g);
            emit Refunded(gameId, "no reports");
        } else {
            revert("report window open");
        }
    }

    /// @notice Creator withdraws an unjoined game. Refunds the stake.
    function cancelGame(uint256 gameId) external {
        Game storage g = games[gameId];
        require(g.state == GameState.Open, "not open");
        require(msg.sender == g.player1, "not creator");
        g.state = GameState.Settled;
        require(mft.transfer(g.player1, g.wager), "refund xfer");
        emit Refunded(gameId, "canceled");
    }

    function getGame(uint256 gameId) external view returns (
        address player1, address player2, uint256 wager, GameState state,
        uint256 startTime, address reportedWinner, address reportedBy, uint256 reportTime
    ) {
        Game storage g = games[gameId];
        return (g.player1, g.player2, g.wager, g.state, g.startTime, g.reportedWinner, g.reportedBy, g.reportTime);
    }

    function _pay(Game storage g, uint256 gameId, address to, uint256 amount) internal {
        g.state = GameState.Settled;
        require(mft.transfer(to, amount), "payout xfer");
        emit Settled(gameId, to, amount);
    }

    function _refund(Game storage g) internal {
        g.state = GameState.Settled;
        require(mft.transfer(g.player1, g.wager), "refund p1");
        require(mft.transfer(g.player2, g.wager), "refund p2");
    }
}
